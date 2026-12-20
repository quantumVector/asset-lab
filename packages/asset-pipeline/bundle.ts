import { parseJson } from "./json.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, lstatSync, existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  journal,
  reportPath,
  webCriteriaPath,
  manifest,
  metrics,
  recipe,
  relativePath,
  sha256,
  type Asset,
  type Metrics,
} from "../asset-schema/index.ts";
import { verifyHistory, verifyVerdict } from "./verdict.ts";
import { analyze } from "./analyze.ts";
import { pixels, rgbHash, sha } from "./images.ts";

export function json(path: string) {
  return parseJson(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path)));
}
// Проверка и разбор одних и тех же байтов. Хеш поступает из независимой передачи.
export function pinnedJson(path: string, expected: string) {
  const bytes = readFileSync(path);
  assert.equal(sha(bytes), sha256.parse(expected), "SHA-256 " + path);
  return parseJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
export function hash(path: string) {
  return sha(readFileSync(path));
}

function matchesCriteria(path: string, bytes: Buffer, expected: string) {
  if (sha(bytes) === expected) return true;
  // Приложения уточняют порядок выпуска, сохраняя байты закреплённых критериев.
  const marker = path === "docs/QUALITY_GATES.md" ? "OWNER_ACCEPTED: приложение к регламенту"
    : path === "docs/ASSET_STANDARDS.md" || path === webCriteriaPath ? "Действующий порядок выпуска" : null;
  if (!marker) return false;
  const appendix = bytes.indexOf("\n<!-- " + marker + " -->\n");
  return appendix !== -1 && sha(bytes.subarray(0, appendix)) === expected;
}

export function regular(root: string, name: string) {
  let path = root;
  for (const part of relativePath.parse(name).split("/")) {
    path = join(path, part);
    assert(!lstatSync(path).isSymbolicLink(), "Ссылка " + path);
  }
  assert(lstatSync(path).isFile(), "Не файл " + name);
  return path;
}

export function inventory(root: string, allowEmpty = false) {
  assert(lstatSync(root).isDirectory(), "Не каталог " + root);
  const files: Record<string, string> = Object.create(null);
  function scan(dir: string) {
    const entries = readdirSync(join(root, dir), { withFileTypes: true });
    if (!allowEmpty) assert(entries.length, "Пустой каталог " + dir);
    for (const entry of entries) {
      const name = dir + entry.name;
      if (entry.isDirectory()) scan(name + "/");
      else {
        assert(entry.isFile(), "Ссылка или специальный файл " + name);
        files[name] = hash(join(root, name));
      }
    }
  }
  scan("");
  return { ...files };
}

export function sameFiles(actual: Record<string, string>, expected: Record<string, string>) {
  for (const [key, value] of Object.entries(expected)) {
    assert(Object.hasOwn(actual, key), "Отсутствует " + key);
    assert.equal(actual[key], value, "SHA-256 " + key);
  }
  for (const key of Object.keys(actual)) assert(Object.hasOwn(expected, key), "Лишний файл " + key);
}

export function inspectBundle(root: string, checkName = true) {
  assert(lstatSync(root).isDirectory(), "Не каталог " + root);
  const a = manifest.parse(json(regular(root, "asset.json")));
  for (const path of Object.keys(a.files)) {
    try {
      regular(root, path);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new Error("Отсутствует " + path);
      throw e;
    }
  }
  const files = inventory(root);
  if (checkName) {
    assert.equal(basename(root), a.version);
    assert.equal(basename(dirname(root)), a.id);
    for (const [folder, name] of [
      [dirname(root), a.version],
      [dirname(dirname(root)), a.id],
    ]) {
      assert.deepEqual(
        readdirSync(folder).filter((entry) => entry.toLowerCase() === name),
        [name],
        "Регистр " + name,
      );
    }
  }
  const expected: Record<string, string> = { "asset.json": files["asset.json"] };
  for (const [path, row] of Object.entries(a.files)) {
    expected[path] = row.sha256;
    assert(Object.hasOwn(files, path), "Отсутствует " + path);
    assert.equal(lstatSync(join(root, path)).size, row.bytes, "Байты " + path);
  }
  sameFiles(files, expected);
  const r = recipe.parse(json(join(root, a.paths.recipe)));
  const m = metrics.parse(json(join(root, a.paths.metrics)));
  for (const key of ["id", "version", "revision"] as const) {
    assert.equal(a[key], r[key], key);
    assert.equal(a[key], m[key], key);
  }
  assert.equal("source/" + r.master.path, a.paths.source);
  assert.equal(files[a.paths.source], r.master.sha256);
  assert.equal(m.source.sha256, r.master.sha256);
  assert.equal(m.source.scene, r.master.scene);
  assert.equal(m.root, r.master.root);
  assert.deepEqual(m.source.object_names, r.master.parts);
  const sources = Object.fromEntries(
    Object.entries(files)
      .filter(([p]) => p.startsWith("source/") && p !== a.paths.recipe)
      .map(([p, h]) => [p.slice(7), h]),
  );
  sameFiles(sources, r.source_sha256);
  assert.equal(m.sha256, files[a.paths.glb]);
  assert.equal(m.bytes, a.files[a.paths.glb].bytes);
  assert.equal(m.sha256, r.expected_glb_sha256.final);
  assert.equal(m.scene, r.glTF_scene);
  assert.deepEqual(m.roundtrip.settings, r.reimport);
  const { width, height, data } = pixels(readFileSync(join(root, a.paths.preview)), a.paths.preview);
  assert.deepEqual({ width, height, rgb8_sha256: rgbHash(data) }, m.preview);
  assert.deepEqual(m.preview, r.expected_preview);
  return { a, r, m, files };
}

function verifySelfCheck(
  repo: string, report: string, evidence: Record<string, string>,
  files: Record<string, string>, event: string, criteria: Record<string, string>,
) {
  const dir = dirname(report);
  const steps = ["snapshot", "bundle", "journal", "glb", "export", "reproduce", "optimization"];
  if (Object.hasOwn(files, "source/rebuild.py")) steps.push("recipe");
  steps.push("import", "controls", "frames", "unchanged");
  const run = pinnedJson(regular(repo, report), evidence[report]);
  assert.equal(run.summary?.exit, 0, "Техническая самопроверка не завершилась успешно");
  assert.equal(run.summary.report, report, "Путь отчёта самопроверки");
  assert.deepEqual(run.expected, steps, "Неполный прогон самопроверки");
  assert.deepEqual(
    run.rows.map(({ id, status, detail }: { id: string; status: string; detail: string }) => [id, status, detail]),
    steps.map((id) => [id, "PASS", dir + "/" + id + ".json"]),
    "Не все шаги самопроверки прошли",
  );
  for (const step of ["snapshot", "unchanged"]) {
    const path = dir + "/" + step + ".json";
    const snapshot = pinnedJson(regular(repo, path), evidence[path]);
    sameFiles(snapshot.files, files);
  }
  const path = dir + "/journal.json";
  const bound = pinnedJson(regular(repo, path), evidence[path]);
  assert.equal(bound.event, event, "Регистрация в отчёте самопроверки");
  for (const [path, expected] of Object.entries(criteria))
    assert.equal(bound.criteria[path], expected, "Критерий самопроверки " + path);
}

export function bindings(repo: string, ledger: string, a: Asset, files: Record<string, string>) {
  assert(lstatSync(ledger).isFile(), "Журнал");
  const events = journal
    .parse(json(ledger))
    .events.filter((e) => e.assetId === a.id && e.assetVersion === a.version);
  const first = events[0];
  assert(first?.type === "FIRST_SUBMISSION", "Нет регистрации");
  assert.equal(first.assetSha256, files["asset.json"], "Манифест в журнале");
  assert.equal(first.glbSha256, files[a.paths.glb], "GLB в журнале");
  assert.equal(first.revision, a.revision);
  let localRecord: string | undefined;
  if (first.task.startsWith("work/")) {
    const bytes = readFileSync(regular(repo, first.task));
    assert.equal(sha(bytes), first.evidence[first.task], "Доказательство передачи комплекта");
    localRecord = bytes.toString("utf8");
    assert(localRecord.includes(first.assetSha256) && localRecord.includes(first.glbSha256), "Хеши передачи комплекта");
  }
  const git = (...args: string[]) =>
    execFileSync("git", ["--no-replace-objects", ...args], {
      cwd: resolve(repo), stdio: ["ignore", "pipe", "pipe"],
      // Вложения в evidence и истории могут превышать стандартный лимит stdout в 1 МиБ.
      ...((args[0] === "show" || args[1] === "blob") && { maxBuffer: Infinity }),
    });
  const revision = (commit: string, descendant: string) => {
    assert.equal(git("cat-file", "-t", commit).toString().trim(), "commit", commit);
    git("merge-base", "--is-ancestor", commit, descendant);
  };
  revision(first.reviewBase, "HEAD");
  const verified = [];
  const prior = new Map<string, string>();
  let currentCriteria = first.criteria;
  let webCriteriaCommit = first.reviewBase;
  for (const e of events) {
    if (e.type === "WEB_CRITERIA_UPDATE") {
      revision(e.criteriaCommit, "HEAD");
      revision(webCriteriaCommit, e.criteriaCommit);
      assert.notEqual(e.criteriaCommit, webCriteriaCommit, "Нужна новая ревизия критериев Web");
      webCriteriaCommit = e.criteriaCommit;
      currentCriteria = e.criteria;
    }
    if (e.type === "GATE_REVIEW") {
      revision(e.reviewedCommit, e.reviewCommit);
      revision(e.reviewCommit, "HEAD");
      if (e.gate === "Web" && !Object.hasOwn(e.criteria, webCriteriaPath)) {
        assert(!git("ls-tree", "--name-only", e.reviewCommit, "--", webCriteriaPath).length,
          "Заключение Web требует действующих критериев");
      }
      const previous = prior.get(e.gate);
      if (previous) {
        assert.notEqual(e.reviewCommit, previous, "Нужна новая ревизия заключения");
        revision(previous, e.reviewCommit);
      }
      git("merge-base", "--is-ancestor", first.reviewBase, e.reviewedCommit);
      const task = localRecord ?? git("show", e.reviewedCommit + ":" + first.task).toString();
      assert(task.includes(first.assetSha256) && task.includes(first.glbSha256),
        "В проверенной ревизии отсутствует передача комплекта");
    }
    for (const [path, expected] of Object.entries(e.criteria)) {
      const bytes = path === webCriteriaPath
        ? git("show", webCriteriaCommit + ":" + path)
        : readFileSync(regular(repo, path));
      assert(matchesCriteria(path, bytes, expected), "Критерий " + path);
      // Сборка может предшествовать решению о новых критериях Web.
      if (e.type === "GATE_REVIEW" && path !== webCriteriaPath)
        assert(matchesCriteria(path, git("show", e.reviewedCommit + ":" + path), expected),
          "Критерий ревизии " + path);
    }
    for (const [path, expected] of Object.entries(e.evidence)) {
      const commit = e.type === "GATE_REVIEW" && path.startsWith("docs/") ? e.reviewCommit : null;
      const bytes = commit ? git("show", commit + ":" + path) : readFileSync(regular(repo, path));
      const measured = sha(bytes);
      assert.equal(measured, expected, "Доказательство " + path);
      if (e.type === "WEB_CRITERIA_UPDATE" || e.type === "OWNER_ACCEPTED" || e.type === "ASSET_APPROVAL" ||
          e.type === "DISTRIBUTION" || e.type === "PUBLICATION") {
        const { evidence, ...decision } = e;
        assert.equal(Object.keys(evidence).length, 1, "Один документ решения");
        const proof = parseJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
        assert.deepEqual(proof, decision, "Содержание решения");
      }
      if (e.type === "BROWSER_CHECK") {
        const { evidence, ...check } = e;
        assert(Object.hasOwn(evidence, e.frame) && Object.keys(evidence).length === 2,
          "Нужны запись и кадр браузера");
        if (path !== e.frame) {
          assert(path.startsWith("work/") && path.endsWith(".json"), "Путь записи браузерной проверки");
          assert.deepEqual(parseJson(bytes.toString("utf8")), check, "Содержание браузерной проверки");
        }
      }
      if (e.type === "GATE_REVIEW" && path === reportPath(e)) {
        const decision = verifyVerdict(e, bytes, measured);
        const previous = prior.get(e.gate);
        if (previous) verifyHistory(git, previous, e.reviewCommit, path, decision);
        prior.set(e.gate, e.reviewCommit);
      }
      verified.push({ path, commit, sha256: measured });
    }
    if (e.type === "TECHNICAL_SELF_CHECK") {
      const criteria = Object.fromEntries(first.criteriaByGate.Technical.map((path) => [path, e.criteria[path]]));
      verifySelfCheck(repo, e.report, e.evidence, files, first.eventId, criteria);
    }
  }
  // Публикация фиксирует факт выпуска и сохраняет предыдущее состояние приёмки.
  const last = events.findLast((e) => e.type !== "PUBLICATION")!;
  const currentWeb = currentCriteria[webCriteriaPath];
  if (currentWeb) {
    assert(matchesCriteria(webCriteriaPath, readFileSync(regular(repo, webCriteriaPath)), currentWeb),
      "Действующий критерий Web");
    assert(matchesCriteria(webCriteriaPath, git("show", "HEAD:" + webCriteriaPath), currentWeb),
      "Критерий Web в HEAD");
  } else if (last.type === "DISTRIBUTION" && last.distributionAuthorized) {
    assert(!git("ls-tree", "--name-only", "HEAD", "--", webCriteriaPath).length &&
      !existsSync(join(repo, webCriteriaPath)), "Разрешение выпуска требует действующих критериев Web");
  }
  return {
    event: first.eventId,
    latest: last.status,
    ...(last.type === "DISTRIBUTION" && last.distributionAuthorized &&
      { distributionBuild: last.targetBuild, distributionUrl: last.url }),
    verified,
    criteria: currentCriteria,
    evidence: first.evidence,
  };
}

export function verifyMetrics(bytes: Buffer, m: Metrics) {
  metrics.parse(m);
  const a = analyze(bytes, m.scene);
  for (const key of [
    "sha256",
    "bytes",
    "json_bytes",
    "bin_bytes",
    "geometry_bytes",
    "png_bytes",
    "pad_bytes",
    "scene",
    "root",
    "nodes",
    "mesh_nodes",
    "positions",
    "unique_meshes",
    "mesh_primitives",
    "unique_triangles",
    "scene_triangles",
    "all_visible_one_pass",
    "measured_draw_calls",
    "axes",
    "bounds",
    "dimensions",
    "modes",
    "accessors",
    "bufferViews",
    "extensions",
    "materials",
    "textures",
    "samplers",
    "texels",
    "mip_texels",
    "estimate_bytes",
  ] as const)
    assert.deepEqual(a[key], m[key], "Метрика " + key);
  assert.equal(a.images.length, Object.keys(m.images).length);
  assert.equal(new Set(a.images.map((im) => im.name)).size, a.images.length, "Повтор имени изображения");
  for (const im of a.images) {
    assert(im.name && Object.hasOwn(m.images, im.name), "Имя изображения");
    const original = m.images[im.name];
    for (const k of ["sha256", "rgb8_sha256", "size", "bytes"] as const)
      assert.deepEqual(im[k], original[k], im.name + "." + k);
  }
  for (const [i, p] of a.primitives.entries()) {
    assert(!p.degenerate && !p.repeated, "Вырожденный треугольник " + i);
    for (const k of [
      "mesh",
      "primitive",
      "material",
      "mode",
      "N",
      "T",
      "POSITION",
      "indexed",
      "repeated",
      "degenerate",
    ] as const)
      assert.equal(p[k], m.primitives[i][k], "Примитив " + i + "." + k);
    for (const k of ["min_area_m2", "min_uv_area", "min_normal_dot"] as const) {
      const v = m.primitives[i][k];
      if (p[k] === null) assert(v == null, k);
      else
        assert(typeof v === "number" && Math.abs(p[k] - v) <= 1e-12 && p[k] > 0, "Качество " + i + "." + k);
    }
  }
  return a;
}
