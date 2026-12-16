import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  chmodSync,
  mkdirSync,
  renameSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  realpathSync,
  existsSync,
  rmSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { PNG } from "pngjs";
import { blenderReport, journal, relativePath, manifest, metrics, recipe } from "../packages/asset-schema/index.ts";
import { inspectBundle, bindings, verifyMetrics } from "../packages/asset-pipeline/bundle.ts";
import { frameProof, frames } from "../packages/asset-pipeline/frames.ts";
import { verifyReceipt } from "../tools/pipeline/receipt.ts";
import { fixture } from "./fixture.ts";

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

function temp(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "asset-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function put(path: string, bytes: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}
function image(red = 0) {
  const png = new PNG({ width: 1, height: 1 });
  png.data.set([red, 0, 0, 255]);
  return PNG.sync.write(png);
}

function synthetic(repo: string) {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  const snapshot = () => {
    git("-c", "user.name=Test", "-c", "user.email=test@example.org", "-c", "commit.gpgSign=false",
      "commit", "-qm", "Контроль");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  put(join(repo, "rules.md"), "rules");
  git("add", "rules.md");
  const commit = snapshot();
  const root = join(repo, "catalog/tile/v002");
  const identity = { id: "tile", version: "v002", revision: "A" };
  const paths = {
    source: "source/tile.blend",
    glb: "exports/tile.glb",
    preview: "previews/tile.png",
    metrics: "reports/metrics.json",
    recipe: "source/recipe.json",
  };
  const data = fixture(false, 3);
  Object.assign(data.doc.nodes[0], { name: "tile" });
  const bytes = data.bytes(),
    glb = sha(bytes),
    source = sha("mock");
  const preview = { width: 1, height: 1, rgb8_sha256: sha(Buffer.alloc(3)) };
  const r = {
    ...identity,
    schema: "1",
    task: "test",
    author: "author",
    date: "2026-01-01",
    git_base: commit,
    source_sha256: { "tile.blend": source },
    tools: { blender: "test" },
    master: {
      path: "tile.blend",
      sha256: source,
      scene: "Main",
      root: "tile",
      collection: "tiles",
      parts: ["plane"],
    },
    glTF_scene: 0,
    export: {},
    reimport: {},
    manual_steps: [],
    render: { resolution: [1, 1], samples: 1, seed: 1, engine: "test" },
    expected_glb_sha256: { baseline: glb, final: glb },
    expected_preview: preview,
  };
  const bounds = [
    [0, 0, 0],
    [1, 1, 0],
  ];
  const m = {
    ...identity,
    tool: "test",
    result: "VALID_LOCAL_PROFILE",
    sha256: glb,
    bytes: bytes.length,
    json_bytes: bytes.length - 108,
    bin_bytes: 80,
    geometry_bytes: 80,
    png_bytes: 0,
    pad_bytes: 0,
    scene: 0,
    root: "tile",
    nodes: 1,
    mesh_nodes: 1,
    positions: 3,
    unique_meshes: 1,
    mesh_primitives: 1,
    unique_triangles: 1,
    scene_triangles: 1,
    all_visible_one_pass: 1,
    measured_draw_calls: null,
    axes: "glTF XYZ, m",
    bounds,
    dimensions: [1, 1, 0],
    modes: [0, 0, 0, 0, 1, 0, 0],
    accessors: 1,
    bufferViews: 2,
    extensions: [],
    materials: [],
    textures: 0,
    images: {},
    samplers: [],
    texels: 0,
    mip_texels: 0,
    estimate_bytes: { RGB8: 0, RGBA8: 0, RGB8_mips: 0, RGBA8_mips: 0 },
    source: {
      sha256: source,
      scene: "Main",
      vertices: 3,
      object_names: ["plane"],
      counts: [3, 3, 1, 1],
      uv: {},
    },
    primitives: [
      {
        mesh: 0,
        primitive: 0,
        mode: 4,
        N: 3,
        T: 1,
        POSITION: 3,
        indexed: false,
        repeated: 0,
        degenerate: 0,
        material: null,
        min_area_m2: 0.5,
      },
    ],
    preview,
    roundtrip: {
      glb,
      settings: {},
      stats: {
        scene: "Main",
        root: "tile",
        objects: ["plane"],
        materials: [],
        collection: [],
        images: {},
        pivot_m: [0, 0, 0],
        vertices: 3,
        triangles: 1,
        xyz_m: [1, 1, 0],
        bounds,
      },
    },
    geometry: { glb },
    surfaces: { glb },
  };
  const files: Record<string, { bytes: number; sha256: string }> = {};
  for (const [p, b] of Object.entries({
    [paths.source]: Buffer.from("mock"),
    [paths.glb]: bytes,
    [paths.preview]: image(),
    [paths.recipe]: Buffer.from(JSON.stringify(r)),
    [paths.metrics]: Buffer.from(JSON.stringify(m)),
  })) {
    put(join(root, p), b);
    files[p] = { bytes: b.length, sha256: sha(b) };
  }
  const a = {
    ...identity,
    schemaVersion: "1",
    title: "Tile",
    description: "test",
    category: "tile",
    purpose: "test",
    style: "test",
    author: "test",
    attribution: "test",
    units: "m",
    pivot: { origin: [0, 0, 0], purpose: "test", blender: "Z", glTF: "Y" },
    license: null,
    rights: { status: "local", distribution: false, scope: "test" },
    provenance: { origin: "test", model: "test", textures: "none", preview: "test", external_resources: [] },
    paths,
    files,
  };
  put(join(root, "asset.json"), JSON.stringify(a));
  const shared = {
    date: "2026-01-01",
    author: "test",
    assetId: "tile",
    assetVersion: "v002",
    revision: "A",
    assetSha256: sha(JSON.stringify(a)),
    glbSha256: glb,
    evidence: { "proof.txt": sha("test") },
    criteria: { "rules.md": sha("rules") },
    status: { Technical: "PENDING", Artistic: "PENDING", Web: "PENDING", Asset: "IN_REVIEW" },
  };
  const first = {
    ...shared,
    eventId: "first",
    type: "FIRST_SUBMISSION",
    reviewBase: commit,
    manifest: "catalog/tile/v002/asset.json",
    glb: "catalog/tile/v002/exports/tile.glb",
    task: "task.md",
    criteriaByGate: { Technical: ["rules.md"], Artistic: ["rules.md"], Web: ["rules.md"] },
    targetBuild: null,
    webLoadedSha256: null,
    verdicts: [],
    userApproval: null,
    distributionAuthorized: false,
    immutable: true,
  };
  put(join(repo, first.task), first.assetSha256 + " " + glb);
  git("add", first.task);
  const reviewedCommit = snapshot();
  const report = "docs/reviews/REVIEW-001-TECHNICAL.md";
  type Issue = { id: string; priority: string; status: string; note: string };
  function publish(round: string, result: string, issues: Issue[] = [], edit = (text: string) => text, path = report) {
    const verdict = {
      submissionEventId: first.eventId, assetId: first.assetId, assetVersion: first.assetVersion,
      revision: first.revision, assetSha256: first.assetSha256, glbSha256: glb,
      reviewedCommit, criteria: first.criteria, gate: "Technical", round, reviewer: "review", result, issues,
    };
    const document = edit([
      "# REVIEW-001", "", `**Technical Quality Gate · ${result}** · ${round}`, "",
      "```assetlab-review", JSON.stringify(verdict), "```", "",
    ].join("\n"));
    put(join(repo, path), document);
    git("add", path);
    const reviewCommit = snapshot();
    return {
      ...shared, ...verdict, eventId: "review-" + round, type: "GATE_REVIEW", reviewCommit,
      evidence: { [path]: sha(document) },
      reportUrl: "https://example.org/blob/" + reviewCommit + "/" + path,
      status: { ...shared.status, Technical: result, Asset: result === "FAIL" ? "CHANGES_REQUIRED" : "IN_REVIEW" },
    };
  }
  const review = publish("R01", "PENDING");
  put(join(repo, "proof.txt"), "test");
  put(join(repo, "rules.md"), "rules");
  const events = { schemaVersion: "1", pathBase: "repository", events: [first, review] };
  const log = join(repo, "events.json");
  put(log, JSON.stringify(events));
  return { root, log, events, first, review, publish, git, snapshot, a, m, r, bytes };
}

test("минимальный независимый комплект и привязки", (t) => {
  const repo = temp(t),
    d = synthetic(repo);
  const { a, m, files } = inspectBundle(d.root);
  assert.equal(verifyMetrics(d.bytes, m).unique_triangles, 1);
  assert.equal(bindings(repo, d.log, a, files).verified.length, 2);
  assert.throws(() => bindings(repo, d.log, a, { ...files, "asset.json": sha("bad") }));
  put(join(repo, "proof.txt"), "other");
  assert.throws(() => bindings(repo, d.log, a, files));
});
test("недопустимые поля, пути, хеши и лицензия", (t) => {
  const { a, m, r } = synthetic(temp(t));
  for (const p of [
    "../file",
    "a/./b",
    "c:\\x",
    "/x",
    "//x",
    "a//b",
    "%2e%2e/file",
    ".DS_Store",
    "a/..",
    "a#b",
    "https://x",
  ])
    assert(!relativePath.safeParse(p).success, p);
  for (const bad of [
    { id: "Bad" },
    { version: "v000" },
    { license: null, rights: { ...a.rights, distribution: true } },
    { paths: { ...a.paths, glb: "../a" } },
    { files: { ...a.files, "exports/Tile.glb": a.files[a.paths.glb] } },
  ])
    assert(!manifest.safeParse({ ...a, ...bad }).success);
  for (const bad of [
    { positions: 0 },
    { measured_draw_calls: 1 },
    { unique_triangles: 2 },
    { sha256: "bad" },
    { scene: -1 },
  ])
    assert(!metrics.safeParse({ ...m, ...bad }).success);
  assert(!recipe.safeParse({ ...r, glTF_scene: 1.5 }).success);
});
test("подмена привязки, повторная регистрация и устаревший статус", (t) => {
  const { events, first, review } = synthetic(temp(t));
  for (const row of [
    first,
    { ...first, eventId: "new" },
    { ...review, eventId: "first" },
    { ...review, glbSha256: sha("bad") },
    { ...review, submissionEventId: "bad" },
    { ...review, criteria: {} },
    { ...review, result: "FAIL" },
    { ...review, gate: "Web" },
  ])
    assert(!journal.safeParse({ ...events, events: [first, row] }).success);
});
for (const defect of ["extra", "missing", "hash", "symlink", "short"])
  test("отказ комплекта " + defect, (t) => {
    const { root, a } = synthetic(temp(t));
    const p = join(root, a.paths.glb);
    if (defect === "extra") put(join(root, ".DS_Store"), "Finder");
    if (defect === "missing") renameSync(p, root + ".outside");
    if (defect === "hash") put(p, Buffer.alloc(a.files[a.paths.glb].bytes));
    if (defect === "short") put(p, "glTF");
    if (defect === "symlink") {
      renameSync(p, root + ".outside");
      symlinkSync(root + ".outside", p);
    }
    assert.throws(() => inspectBundle(root), {
      message: defect === "missing" ? /Отсутствует exports\/tile\.glb/ : /Лишний|SHA-256|Ссылка|Байты/,
    });
    if (defect === "extra") assert.equal(readFileSync(join(root, ".DS_Store"), "utf8"), "Finder");
  });

const conditions = {
  light: {}, support: {}, baseline_differences: {},
  source_differences: {
    "view.png": { size: [1, 1], changed: 0, max: 0, mean_abs: 0, rms: 0, above_8: 0, p99: 0 },
  },
};

test("R005-06: происхождение, условия, замена пары, диагностика и состав", (t) => {
  const dir = temp(t), a = join(dir, "a"), b = join(dir, "b"), proofDir = join(dir, "review");
  const plan = { light: 1 }, file = "renders/light/view.png", list = "checks/light-frames.json";
  function write(root: string, red: number, fields: object = conditions) {
    const data = image(red);
    put(join(root, file), data);
    const bytes = JSON.stringify({ ...fields, files: { "view.png": sha(data) } });
    put(join(root, list), bytes);
    return bytes;
  }
  const original = write(join(proofDir, "reproduction"), 0);
  const outputs = { [list]: sha(original), [file]: sha(image()) };
  const replay = JSON.stringify({ exit: 0, inputs: {}, outputs });
  const pairs = JSON.stringify({ rows: [{
    left: "ref/" + file, right: "review/reproduction/" + file, width: 1, height: 1,
    pixelEqual: true, sha256: [outputs[file], outputs[file]],
  }] });
  put(join(proofDir, "replay.json"), replay);
  put(join(proofDir, "pairs.json"), pairs);
  const load = () => frameProof(proofDir, sha(replay), sha(pairs), {}, plan);
  const proof = load();
  const compare = () => frames(a, b, plan, dir, proof);
  write(a, 0);
  write(b, 0);
  assert.equal(compare().pixels, 1);
  assert.throws(() => frames(a, b, { other: 1 }, dir, proof));
  assert.throws(() => frameProof(proofDir, sha(replay), sha(pairs), {}, { light: 1, extra: 1 }));
  assert.throws(() => frameProof(proofDir, sha(replay), sha("wrong"), {}, plan));
  for (const key of Object.keys(conditions)) {
    const incomplete = { ...conditions };
    Reflect.deleteProperty(incomplete, key);
    write(a, 0, incomplete);
    write(b, 0, incomplete);
    assert.throws(compare);
  }
  write(a, 0, {});
  write(b, 0, {});
  assert.throws(compare);
  write(a, 7);
  write(b, 7);
  assert.throws(compare, /Подмена эталона/);
  write(a, 0);
  const [row] = compare().rows;
  assert.deepEqual([row.changed, row.max, row.pixelEqual], [1, 7, false]);
  assert(existsSync(row.difference!));
  renameSync(join(b, file), join(b, "bad.png"));
  assert.throws(compare);
  write(join(proofDir, "reproduction"), 7);
  assert.throws(load, /SHA-256/);
});

test("CLI: сбой, пропуски и неизменность", (t) => {
  const repo = temp(t),
    { root, first, log } = synthetic(repo);
  renameSync(log, join(repo, "catalog/acceptance.json"));
  put(join(root, ".DS_Store"), "test");
  const result = spawnSync(
    process.execPath,
    [resolve("tools/pipeline/cli.ts"), "run", root, "--trust", first.assetSha256],
    { cwd: repo, encoding: "utf8" },
  );
  const summary = JSON.parse(result.stdout);
  assert.equal(result.status, 1);
  assert.deepEqual(summary.errors, ["snapshot"]);
  assert(summary.skipped.includes("frames"));
  assert.equal(summary.executed + summary.skipped.length, summary.expected);
  assert(existsSync(join(repo, summary.report)));
  assert(existsSync(join(root, ".DS_Store")));
});

test("актуальный отказ заменяет ранний положительный результат", (t) => {
  const { events, first, publish } = synthetic(temp(t));
  const ok = publish("R01", "PASS");
  const fail = publish("R02", "FAIL");
  const parsed = journal.parse({ ...events, events: [first, ok, fail] });
  assert.equal(parsed.events.at(-1)?.status.Technical, "FAIL");
  assert(!journal.safeParse({ ...events, events: [first, ok, { ...fail, status: ok.status }] }).success);
});

test("CLI analyze возвращает измерения или INVALID без итогов, ошибка аргументов имеет код 2", (t) => {
  const repo = temp(t),
    file = join(repo, "triangle.glb");
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, [resolve("tools/pipeline/cli.ts"), "analyze", file, ...args], {
      cwd: repo,
      encoding: "utf8",
    });
  put(file, fixture().bytes());
  const result = cli();
  assert.equal(result.status, 0);
  const success = dirname(join(repo, JSON.parse(result.stdout).report));
  assert.equal(JSON.parse(readFileSync(join(success, "glb.json"), "utf8")).scene_triangles, 2);
  put(file, "bad");
  const broken = cli();
  assert.equal(broken.status, 1);
  const report = join(repo, JSON.parse(broken.stdout).report);
  assert.equal(JSON.parse(readFileSync(report, "utf8")).rows[0].code, "INVALID");
  assert(!existsSync(join(dirname(report), "glb.json")));
  assert.equal(cli("--scene", "-1").status, 2);
});

test("R005-01: ревизии, доказательства, конфликт раунда и состояния замечаний", (t) => {
  const repo = temp(t);
  const { root, log, events, first, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const ok = publish("R01", "PASS");
  const fail = publish("R02", "FAIL");
  function check(...rows: object[]) {
    put(log, JSON.stringify({ ...events, events: [first, ...rows] }));
    return bindings(repo, log, a, files).latest.Technical;
  }
  assert.equal(check(ok, fail), "FAIL");
  assert.throws(() => check(fail, ok), /Конфликт/);
  for (const status of ["OPEN", "open", "OPЕN"])
    assert.throws(() => check({ ...ok, issues: [{ id: "1", priority: "P1", status, note: "test" }] }));
  const missing = "f".repeat(40);
  const local = { "proof.txt": sha("test") };
  for (const change of [
    { evidence: local },
    { evidence: { "docs/reviews/REVIEW-001-ARTISTIC.md": sha("report") } },
    { reviewCommit: missing, evidence: local },
    { reviewCommit: missing, reportUrl: ok.reportUrl.replace(ok.reviewCommit, missing) },
    { reviewedCommit: missing },
    { reviewedCommit: first.reviewBase },
    { reportUrl: ok.reportUrl.replace("TECHNICAL", "ARTISTIC") },
  ])
    assert.throws(() => check({ ...ok, ...change }));
});

test("R005-04: пересчитанный хеш не подтверждает противоречивые счётчики", (t) => {
  const { root, a, bytes } = synthetic(temp(t));
  const { m } = inspectBundle(root);
  const path = a.paths.metrics;
  for (const uv of [
    { triangles: 1, degenerate: 999, overlaps: 0 },
    { triangles: 1, degenerate: 0, overlaps: 1 },
    { triangles: 2, degenerate: 0, overlaps: 0 },
  ]) {
    const changed = { ...m, source: { ...m.source, uv: { steel: uv } } };
    const data = Buffer.from(JSON.stringify(changed));
    put(join(root, path), data);
    a.files[path] = { sha256: sha(data), bytes: data.length };
    put(join(root, "asset.json"), JSON.stringify(a));
    assert.throws(() => inspectBundle(root));
    assert.throws(() => verifyMetrics(bytes, changed));
  }
});

test("R005-04: дерево Blender должно быть полным и связным", (t) => {
  const { m } = synthetic(temp(t));
  const node = (parent: string | null) => ({
    parent, matrix: Array.from({ length: 4 }, (_, i) => [0,1,2,3].map((j) => Number(i === j))),
  });
  const root = { tile: node(null) };
  const hierarchy = { ...root, one: node("tile"), two: node("one") };
  const stats = { ...m.roundtrip.stats, objects: ["one", "two"], triangles: 2, vertices: 6 };
  const report = {
    stats, counts: [6, 6, 2, 2], hierarchy, blender: "test", build: "test", input: m.sha256,
    coverage: { "": { faces: 2, normals: 6, uv: 0 } },
  };
  blenderReport.parse(report);
  for (const bad of [
    { stats: { ...stats, objects: [] }, hierarchy: root },
    { stats: { ...stats, objects: ["one", "one"] } },
    { hierarchy: { ...hierarchy, two: node("absent") } },
    { hierarchy: { ...hierarchy, one: node("two") } },
    { hierarchy: { ...hierarchy, one: node(null) } },
    { hierarchy: { ...hierarchy, extra: node("tile") } },
    { hierarchy: { ...root, one: node("tile") } },
    { coverage: {} },
    { counts: undefined },
    { counts: [6, 7, 2, 2] },
    { counts: [6, 6, 0, 2] },
    { counts: [6, 6, 2, 3] },
    { stats: { ...stats, vertices: 1 }, counts: [1, 6, 2, 2] },
    { stats: { ...stats, vertices: 5 }, counts: [5, 6, 2, 2] },
  ]) assert(!blenderReport.safeParse({ ...report, ...bad }).success);
});

test("R005-05: вся команда, независимый хеш и полная опись", (t) => {
  const dir = temp(t), root = join(dir, "reproduction"), adapter = join(dir, "adapter.py");
  const saved = "checks/final-saved.json", log = "render-source.log";
  const contents = { [saved]: "{}", [log]: "ok" };
  const inputs = { "asset.json": sha("{}") };
  const outputs = { [saved]: sha("{}"), [log]: sha("ok") };
  put(join(dir, "bundle/asset.json"), "{}");
  put(adapter, "adapter");
  put(join(dir, "replay.out"), "");
  put(join(dir, "replay.err"), "");
  for (const [name, data] of Object.entries(contents)) put(join(root, name), data);
  const original = {
    command: ["/python", "-B", "rebuild.py", realpathSync(root), "--full"],
    inputs, outputs, adapter: sha("adapter"), blender: "/blender", started: 1, ended: 2, exit: 0,
  };
  const pin = sha(JSON.stringify(original));
  function verify(receipt: object, digest = pin) {
    put(join(dir, "replay.json"), JSON.stringify(receipt));
    return verifyReceipt(dir, { reused: true, sha256: digest }, "/python", "/blender", adapter, inputs, outputs);
  }
  assert.equal(verify(original).outputs, 2);
  assert.throws(() => verify(original, ""));
  const changed = structuredClone(original);
  changed.command[0] = "/absent/review-005-python";
  assert.throws(() => verify(changed), /SHA-256/);
  assert.throws(() => verify(changed, sha(JSON.stringify(changed))), /python/);
  renameSync(join(root, saved), join(dir, "removed"));
  const lost = { ...original, outputs: { [log]: outputs[log] } };
  assert.throws(() => verify(lost), /SHA-256/);
  assert.throws(() => verify(lost, sha(JSON.stringify(lost))), /Состав повтора/);
  renameSync(join(dir, "removed"), join(root, saved));
  put(join(root, log), "");
  assert.throws(() => verify({ ...original, outputs: { ...outputs, [log]: sha("") } }), /SHA-256/);
  assert.throws(() => verify(original), /render-source/);
});

test("R005-01: подтверждённый Git-отчёт определяет раунд, результат и закрытие", (t) => {
  const repo = temp(t);
  const { root, log, events, first, review, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  function check(...rows: object[]) {
    put(log, JSON.stringify({ ...events, events: [first, ...rows] }));
    return bindings(repo, log, a, files).latest.Technical;
  }
  const promoted = { ...review, result: "PASS", status: { ...review.status, Technical: "PASS" } };
  assert.throws(() => check(promoted), /Заголовок/);
  assert.throws(() => check({ ...review, round: "R02" }), /Заголовок/);
  assert.throws(() => check(review, { ...promoted, eventId: "third", round: "R02" }), /Повтор заключения/);
  assert.throws(() => check({ ...review, reviewer: "other" }), /Содержание/);
  assert.throws(() => check(publish("R02", "PASS", [], (s) => s.replace("PASS", "PENDING"))), /Заголовок/);
  assert.throws(() => check(publish("R02", "PASS", [], (s) => s.split("```")[0])), /assetlab-review/);
  assert.throws(() => check(publish("R02", "PASS", [], (s) => s + s)), /одно заключение/);
  assert.throws(() => check(publish("R02", "PASS", [], (s) => s.replace('"PASS"', '"FAIL"'))), /Содержание/);

  const open = { id: "S-1", priority: "P1", status: "OPEN", note: "Неверный размер" };
  const closed = { ...open, status: "CLOSED", note: "Повторное измерение подтверждает 1 м" };
  const failed = publish("R02", "FAIL", [open]);
  const repeated = publish("R03", "FAIL", [open]);
  const passed = publish("R04", "PASS", [closed]);
  assert.equal(check(review, failed, repeated), "FAIL");
  assert.throws(() => check(review, { ...failed, issues: [] }), /Содержание/);
  assert.throws(() => check(review, { ...failed, issues: [{ ...open, priority: "P2" }] }), /Содержание/);
  assert.equal(check(review, failed, repeated, passed), "PASS");
  assert.throws(() => check(failed, { ...passed, issues: [] }), /Нет решения/);
  assert.throws(() => check(failed, { ...passed, issues: [{ ...closed, priority: "P3" }] }), /Нет решения/);
  assert.throws(() => check(failed, { ...repeated, issues: [closed] }), /Содержание/);
  assert.throws(() => check(failed, { ...passed, issues: [{ ...closed, note: "Иной довод" }] }), /Содержание/);
  const unproven = publish("R05", "PASS");
  assert.throws(() => check(failed, unproven), /Нет решения/);
  assert.throws(() => check(failed, { ...unproven, issues: [closed] }), /Содержание/);
});

test("R005-01: P0/P1 требуют FAIL, P2 допускает ожидание, P3 допускает PASS", (t) => {
  const { events, first, review } = synthetic(temp(t));
  for (const priority of ["P0", "P1", "P2", "P3"]) {
    const issues = [{ id: "X", priority, status: "OPEN", note: "Основание" }];
    for (const result of ["PENDING", "PASS", "FAIL"]) {
      const status = { ...review.status, Technical: result, Asset: result === "FAIL" ? "CHANGES_REQUIRED" : "IN_REVIEW" };
      const e = { ...review, status, result, issues };
      assert.equal(journal.safeParse({ ...events, events: [first, e] }).success,
        result === "FAIL" || priority === "P3" || (priority === "P2" && result === "PENDING"));
    }
  }
});

test("R005-04: одинаковые инварианты metrics и blenderReport", (t) => {
  const { m } = synthetic(temp(t));
  const matrix = Array.from({ length: 4 }, (_, i) => [0, 1, 2, 3].map((j) => Number(i === j)));
  function check(counts: number[], parts: number, expected: boolean) {
    const [vertices, , , triangles] = counts;
    const objects = Array.from({ length: parts }, (_, i) => "part" + i);
    const children = Object.fromEntries(objects.map((name) => [name, { parent: "tile", matrix }]));
    const stats = { ...m.roundtrip.stats, vertices, triangles };
    const source = { ...m.source, vertices, counts, object_names: objects };
    const label = counts.join("/") + " K=" + parts;
    assert.equal(metrics.safeParse({
      ...m, source, scene_triangles: triangles, roundtrip: { ...m.roundtrip, stats },
    }).success, expected, "metrics " + label);
    assert.equal(blenderReport.safeParse({
      blender: "test", build: "test", input: m.sha256, stats: { ...stats, objects }, counts,
      hierarchy: { tile: { parent: null, matrix }, ...children },
      coverage: { "": { faces: triangles, normals: 3 * triangles, uv: 0 } },
    }).success, expected, "blenderReport " + label);
  }

  for (const [parts, counts] of [
    [1, [3, 3, 1, 1]], [1, [4, 4, 1, 2]], [1, [4, 5, 2, 2]], [1, [4, 6, 4, 4]],
    [1, [6, 6, 2, 2]], [2, [6, 6, 2, 2]], [2, [7, 9, 5, 5]], [3, [48, 72, 30, 84]],
    [3, [90, 90, 3, 84]], [67, [5594, 5594, 67, 5460]], [67, [2864, 5042, 2312, 5460]],
  ] as const) check([...counts], parts, true);
  for (const [parts, counts] of [
    [1, [48, 72, 0, 84]], [1, [1, 72, 30, 84]], [1, [48, 0, 30, 84]], [1, [48, 71, 30, 84]],
    [1, [48, 73, 30, 84]], [1, [48, 145, 30, 84]], [1, [48, 72, 30, 29]], [1, [4, 4, 1, 3]],
    [1, [3, 4, 2, 2]], [1, [6, 5, 2, 2]], [1, [0, 0, 0, 0]], [2, [6, 6, 1, 4]],
    [2, [5, 6, 2, 2]], [1, [5, 5, 2, 2]], [3, [89, 90, 3, 84]], [3, [89, 89, 3, 84]],
    [67, [2864, 5042, 67, 5460]], [67, [5593, 5594, 67, 5460]], [67, [10083, 10083, 2312, 5460]],
    [1, [3, 3, 2, 2]], [1, [4, 6, 2, 2]], [1, [6, 7, 3, 3]], [3, [9, 9, 4, 4]], [1, [4.5, 5, 2, 2]],
  ] as const) check([...counts], parts, false);

  for (const k of [2, 3, 6, 13, 67]) {
    check([6*k, 8*k+1, 2*k+1, 12*k], k, false); // B=0, F<3K
    check([11*k+1, 12*k, 6*k, 12*k], k, false); // B=0, E−V<K
    for (const c of [1, k-1, k]) {
      const o = k - c;
      // Замкнутые пары треугольников с четырёхугольником и одиночные треугольники.
      check([4*c+3*o, 5*c+3*o, 3*c+o, 4*c+o], k, true);
      // Тетраэдры и открытые детали, в том числе граница с остатком B mod 3.
      for (const r of o ? [0, 1, 2] : [0]) {
        const v = 4*c+3*o+r, e = 6*c+3*o+r, f = 4*c+o, t = f+r;
        check([v, e, f, t], k, true);
        check([e-c+1, e, f, t], k, false);
        check([v, e, 3*c+o-1, t+2*(c+1)], k, false);
      }
    }
  }
  for (const [k, row] of [
    [67, [2864, 2865, 135, 5460]], [67, [2864, 2866, 135, 5459]], [3, [48, 49, 7, 84]],
    [1, [4, 6, 2, 3]], [1, [5, 10, 4, 4]], [2, [7, 9, 4, 6]], [2, [8, 11, 4, 10]],
  ] as const) check([...row], k, false);

  for (const n of [3, 4, 5, 12, 128]) {
    // Открытый веер, замкнутая бипирамида, два n-угольника с общим ребром.
    check([n + 1, 2 * n, n, n], 1, true);
    check([n + 2, 3 * n, 2 * n, 2 * n], 1, true);
    check([2 * n - 2, 2 * n - 1, 2, 2 * n - 4], 1, true);
    check([2 * n - 1, 2 * n - 1, 2, 2 * n - 4], 1, false);
    for (const k of [1, 2, 7]) {
      check([k * n, k * n, k, k * (n - 2)], k, true);
      check([k * n - 1, k * n, k, k * (n - 2)], k, false);
    }
  }
});

test("R005-04: CLI сверяет измеренные E и F независимо от согласованных агрегатов", (t) => {
  const repo = temp(t);
  const { root, first, events, a, r, m } = synthetic(repo);
  // Полоса из четырёх треугольников. Измерение мастера подаём через тот же файл, что и Blender.
  const strip = fixture(true, 6, 5);
  Object.assign(strip.doc.nodes[0], { name: "tile" });
  const bytes = strip.bytes(), glb = sha(bytes);
  const stats = { ...m.roundtrip.stats, vertices: 6, triangles: 4, collection: ["tiles"] };
  const matrix = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => Number(i === j)));
  const report = {
    blender: "test", build: "1", input: m.source.sha256, glb, stats, counts: [6, 9, 4, 4],
    hierarchy: { tile: { parent: null, matrix }, plane: { parent: "tile", matrix } },
    coverage: { "": { faces: 4, normals: 12, uv: 0 } },
  };
  blenderReport.parse(report);
  const app = join(repo, "blender-test");
  put(app, [
    "#!/bin/sh", "set -eu", 'for dest do :; done', 'mkdir "$dest"',
    'cp "$FIXTURE/stats.json" "$dest/stats.json"', 'cp "$FIXTURE/model.glb" "$dest/model.glb"', "",
  ].join("\n"));
  chmodSync(app, 0o700);
  put(join(repo, "stats.json"), JSON.stringify(report));
  put(join(repo, "model.glb"), bytes);
  function replace(path: string, data: Buffer) {
    put(join(root, path), data);
    a.files[path] = { sha256: sha(data), bytes: data.length };
  }
  replace(a.paths.glb, bytes);
  replace(a.paths.recipe, Buffer.from(JSON.stringify({
    ...r, tools: { blender: "test 1" }, expected_glb_sha256: { baseline: glb, final: glb },
  })));
  for (const counts of [[6, 10, 4, 4], [6, 9, 3, 4], [7, 9, 4, 4]]) {
    const changed = {
      ...m, sha256: glb, bytes: bytes.length, json_bytes: bytes.length - 108,
      unique_triangles: 4, scene_triangles: 4, positions: 6, modes: [0, 0, 0, 0, 0, 1, 0], accessors: 2,
      bounds: [[0, 0, 0], [1, 1, 1]], dimensions: [1, 1, 1],
      primitives: [{ ...m.primitives[0], mode: 5, N: 6, T: 4, POSITION: 6, indexed: true }],
      source: { ...m.source, counts, vertices: counts[0] },
      roundtrip: { ...m.roundtrip, glb, stats }, geometry: { glb }, surfaces: { glb },
    };
    metrics.parse(changed);
    replace(a.paths.metrics, Buffer.from(JSON.stringify(changed)));
    const asset = JSON.stringify(a), assetSha256 = sha(asset);
    put(join(root, "asset.json"), asset);
    put(join(repo, "catalog/acceptance.json"), JSON.stringify({
      ...events, events: [{ ...first, assetSha256, glbSha256: glb }],
    }));
    const run = spawnSync(process.execPath, [resolve("tools/pipeline/cli.ts"), "run", root, "--trust", assetSha256],
      { cwd: repo, encoding: "utf8", env: { ...process.env, BLENDER: app, FIXTURE: repo } });
    const summary = JSON.parse(run.stdout);
    assert.equal(run.status, 1);
    assert.deepEqual(summary.errors, ["export"]);
    const detail = JSON.parse(readFileSync(join(repo, summary.report), "utf8"));
    assert.match(detail.rows.find((row: { id: string }) => row.id === "export").message, /V\/E\/F\/T мастера/);
  }
});

test("R005-01: история решения при наследовании, переносе и новой редакции", (t) => {
  const repo = temp(t);
  const { root, events, first, log, git, snapshot, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const open = { id: "S-1", priority: "P1", status: "OPEN", note: "Размер" };
  const closed = { ...open, status: "CLOSED", note: "Измерено" };
  const path = "docs/reviews/REVIEW-OLD-TECHNICAL.md";
  const old = publish("R03", "PASS", [closed], undefined, path);
  const fail = publish("R02", "FAIL", [open]);
  function check(row: typeof old, commit = row.reviewCommit, file = Object.keys(row.evidence)[0]) {
    const next = { ...row, reviewCommit: commit, reportUrl: "https://example.org/blob/" + commit + "/" + file,
      evidence: { [file]: Object.values(row.evidence)[0] } };
    put(log, JSON.stringify({ ...events, events: [first, fail, next] }));
    return bindings(repo, log, a, files).latest.Technical;
  }
  put(join(repo, "other.txt"), "Независимое изменение");
  git("add", "other.txt");
  const descendant = snapshot();
  assert.throws(() => check(old, descendant), /уже существовало/);
  const moved = path.replace("OLD", "MOVED");
  git("mv", path, moved);
  const renamed = snapshot();
  assert.throws(() => check(old, renamed, moved), /уже существовало/);
  git("rm", moved);
  snapshot();
  const restored = publish("R03", "PASS", [closed], (s) => s + "\nНовая подпись\n");
  assert.throws(() => check(restored), /уже существовало/);
  assert.equal(check(publish("R04", "PASS", [closed])), "PASS");
});

test("R005-01: влитая ветка не наследовала отказ", (t) => {
  const repo = temp(t);
  const { root, events, first, log, git, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  git("branch", "parallel");
  const fail = publish("R02", "FAIL");
  git("switch", "-q", "parallel");
  const old = publish("R03", "PASS", [], undefined, "docs/reviews/REVIEW-SIDE-TECHNICAL.md");
  git("switch", "-q", "-");
  git("-c", "user.name=Test", "-c", "user.email=test@example.org", "-c", "commit.gpgSign=false",
    "merge", "-qm", "Слияние", "parallel");
  const reviewCommit = git("rev-parse", "HEAD");
  const inherited = { ...old, reviewCommit, reportUrl: old.reportUrl.replace(old.reviewCommit, reviewCommit) };
  put(log, JSON.stringify({ ...events, events: [first, fail, inherited] }));
  assert.throws(() => bindings(repo, log, a, files), /уже существовало/);
});

for (const remove of [false, true]) {
  test("R005-08: PNG и бинарное доказательство " + (remove ? "удалены" : "сохранены"), (t) => {
    const repo = temp(t);
    const { root, events, first, log, git, publish } = synthetic(repo);
    const { a, files } = inspectBundle(root);
    const png = "docs/reviews/front.png", data = "docs/reviews/raw.bin";
    put(join(repo, png), image());
    put(join(repo, data), Buffer.concat([Buffer.alloc(1024 * 1024, 0xff), Buffer.from("assetlab-review")]));
    git("add", png, data);
    const open = { id: "S-1", priority: "P1", status: "OPEN", note: "Размер" };
    const prior = remove ? publish("R02", "FAIL", [open]) : publish("R02", "PASS");
    for (const path of [png, data]) prior.evidence[path] = sha(readFileSync(join(repo, path)));
    if (remove) git("rm", png, data);
    const next = remove ? publish("R03", "PASS", [{ ...open, status: "CLOSED" }]) : publish("R03", "FAIL", [open]);
    function check(row: typeof prior) {
      put(log, JSON.stringify({ ...events, events: [first, row, next] }));
      return bindings(repo, log, a, files);
    }
    const result = check(prior);
    assert.equal(result.latest.Technical, remove ? "PASS" : "FAIL");
    for (const path of [png, data]) {
      assert(result.verified.some((v) => v.path === path && v.commit === prior.reviewCommit && v.sha256 === prior.evidence[path]));
      const evidence = { ...prior.evidence, [path]: sha("подмена") };
      assert.throws(() => check({ ...prior, evidence }), /Доказательство/);
    }
  });
}

test("R005-08: неверный UTF-8 в тексте при верном SHA-256 заключения", (t) => {
  const repo = temp(t);
  const { root, events, first, log, git, snapshot, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const row = publish("R02", "PASS");
  const path = Object.keys(row.evidence)[0];
  const bytes = Buffer.concat([readFileSync(join(repo, path)), Buffer.from([0xff])]);
  put(join(repo, path), bytes);
  git("add", path);
  const reviewCommit = snapshot();
  const broken = { ...row, reviewCommit, evidence: { [path]: sha(bytes) },
    reportUrl: row.reportUrl.replace(row.reviewCommit, reviewCommit) };
  put(log, JSON.stringify({ ...events, events: [first, broken] }));
  assert.throws(() => bindings(repo, log, a, files), { code: "ERR_ENCODING_INVALID_ENCODED_DATA" });
});

test("R005-08/R005-01: рядом с PNG был удалённый блок без заголовка и расширения", (t) => {
  const repo = temp(t);
  const { root, events, first, log, git, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const draft = "docs/reviews/draft", png = "docs/reviews/front.png";
  put(join(repo, png), image());
  git("add", png);
  const closed = { id: "S-1", priority: "P1", status: "CLOSED", note: "Измерено" };
  publish("R03", "PASS", [closed], (s) => "\uFEFF" + blockFirst(s).split("\n\n")[0]
    .replaceAll("```", "~~~~").replaceAll("\n", "\r"), draft);
  git("rm", draft);
  const fail = publish("R02", "FAIL", [{ id: "S-1", priority: "P1", status: "OPEN", note: "Размер" }]);
  const copy = publish("R03", "PASS", [closed]);
  put(log, JSON.stringify({ ...events, events: [first, fail, copy] }));
  assert.throws(() => bindings(repo, log, a, files), /Решение уже существовало/);
});

function blockFirst(s: string) {
  const [title, heading, block] = s.trimEnd().split("\n\n");
  return [block, title, heading, ""].join("\n\n");
}

const formats: [string, (s: string) => string][] = [
  ["BOM перед блоком", (s) => "\uFEFF" + s],
  ["CRLF", (s) => s.replaceAll("\n", "\r\n")],
  ["CR", (s) => s.replaceAll("\n", "\r")],
  ["BOM, отступы и длинная ограда", (s) => "\uFEFF" + s
    .replace("```assetlab-review", "   ~~~~ \tassetlab-review  ").replace("```", " ~~~~~\t")
    .replace("Quality Gate", "Quality\tGate").replaceAll("\n", "\r\n")],
  ["поля, пробелы и escape", (s) => s.replace(/^\{.+\}$/m, (row) =>
    JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(row)).reverse()), null, 2)
      .replace('"status"', '"st\\u0061tus"'))],
  ["порядок разделов", (s) => s.slice(s.indexOf("# REVIEW")) + s.slice(0, s.indexOf("# REVIEW"))],
];

for (const [label, format] of formats) {
  test("R005-01: одно решение в Git — " + label, (t) => {
    const repo = temp(t);
    const { root, events, first, log, publish } = synthetic(repo);
    const { a, files } = inspectBundle(root);
    function check(...rows: object[]) {
      put(log, JSON.stringify({ ...events, events: [first, ...rows] }));
      return bindings(repo, log, a, files).latest.Technical;
    }
    const open = { id: "S-1", priority: "P1", status: "OPEN", note: "Размер" };
    const closed = { ...open, status: "CLOSED", note: "Измерено" };
    const prior = publish("R03", "PASS", [closed], (s) => format(blockFirst(s)));
    const fail = publish("R02", "FAIL", [open]);
    const copy = publish("R03", "PASS", [closed], blockFirst);
    assert.notDeepEqual(prior.evidence, copy.evidence);
    assert.equal(check(prior), "PASS");
    assert.equal(check(copy), "PASS");
    assert.throws(() => check(fail, copy), /Решение уже существовало/);
    const fresh = publish("R03", "PASS", [{ ...closed, note: "После исправления измерено 1 м" }]);
    assert.equal(check(fail, fresh), "PASS");
  });
}

test("R005-01: порядок замечаний задан событием, перестановка не обновляет решение", (t) => {
  const repo = temp(t);
  const { root, events, first, log, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const closed = ["S-1", "S-2"].map((id) => ({ id, priority: "P1", status: "CLOSED", note: "Измерено" }));
  publish("R03", "PASS", closed);
  const fail = publish("R02", "FAIL", closed.map((issue) => ({ ...issue, status: "OPEN" })));
  const reordered = publish("R03", "PASS", closed.toReversed());
  const check = () => bindings(repo, log, a, files);
  put(log, JSON.stringify({ ...events, events: [first, { ...reordered, issues: closed }] }));
  assert.throws(check, /Содержание/);
  put(log, JSON.stringify({ ...events, events: [first, fail, reordered] }));
  assert.throws(check, /Решение уже существовало/);
});

test("R005-01: неоднозначные ключи в журнале и заключении, заголовки и блоки", (t) => {
  const repo = temp(t);
  const { root, events, first, log, publish } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const issue = { id: "S-1", priority: "P1", status: "CLOSED", note: 'Текст } "ключ": {' };
  const check = () => bindings(repo, log, a, files);
  put(log, JSON.stringify(events).replace('"events":', '"events":[],"events":'));
  assert.throws(check, /Повтор ключа/);
  for (const [edit, error] of [
    [(s: string) => s.replace('"status":', '"status":"OPEN","status":'), /Повтор ключа/],
    [(s: string) => s.replace('"status":', '"st\\u0061tus":"OPEN","status":'), /Повтор ключа/],
    [(s: string) => s.replace('"result":', '"result":"FAIL","result":'), /Повтор ключа/],
    [(s: string) => " **Technical Quality Gate · FAIL** · R02\n" + s, /одно заключение/],
    [(s: string) => "\t**Web Quality Gate · PENDING** · R05\n" + s, /одно заключение/],
    [(s: string) => s.replace(" · R02", " · R02  **Technical Quality Gate · FAIL** · R02"), /одно заключение/],
    [(s: string) => s.replace(" · R02", " · R02 · FAIL"), /Заголовок/],
    [(s: string) => s + s.split("\n").slice(4, 7).map((line) => "> " + line).join("\n")
      .replace('"PASS"', '"FAIL"').replace('"CLOSED"', '"OPEN"'), /один блок/],
    [(s: string) => s.replace("```assetlab-review", "> ```assetlab-review"), /один блок/],
    [(s: string) => s + "  > > ~~~~ assetlab-review\n> > {}\n> > ~~~~", /один блок/],
    [(s: string) => s.replace("```assetlab-review", "````assetlab-review"), /один блок/],
    [(s: string) => s + "  ~~~assetlab-review\n{}\n  ~~~\n", /один блок/],
  ] as const) {
    const row = publish("R02", "PASS", [issue], edit);
    put(log, JSON.stringify({ ...events, events: [first, row] }));
    assert.throws(check, error);
  }
  const ok = publish("R02", "PASS", [issue, { ...issue, id: "S-2" }]);
  put(log, JSON.stringify({ ...events, events: [first, ok] }));
  assert.equal(check().latest.Technical, "PASS");
});

test("R005-07: CLI сохраняет 1.6e308 и не пишет частичный glb.json при переполнении", (t) => {
  const repo = temp(t);
  const file = join(repo, "extent.glb");
  const f = fixture();
  f.bin.writeFloatLE(-1, 0);
  f.position.min[0] = -1;
  for (const scale of [8e307, 1e308]) {
    Object.assign(f.doc.nodes[0], { scale: [scale, 1, 1] });
    put(file, f.bytes());
    const run = spawnSync(process.execPath, [resolve("tools/pipeline/cli.ts"), "analyze", file],
      { cwd: repo, encoding: "utf8" });
    const report = join(repo, JSON.parse(run.stdout).report);
    const result = join(dirname(report), "glb.json");
    if (scale === 8e307) {
      assert.equal(run.status, 0);
      assert.deepEqual(JSON.parse(readFileSync(result, "utf8")).dimensions, [1.6e308, 1, 1]);
    } else {
      assert.equal(run.status, 1);
      const [row] = JSON.parse(readFileSync(report, "utf8")).rows;
      assert.equal(row.code, "INVALID");
      assert.match(row.message, /dimensions\.0.*конечный габарит/);
      assert(!existsSync(result));
    }
  }
});
