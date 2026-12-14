import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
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
  put(join(repo, report), "report");
  git("add", report);
  const reviewCommit = snapshot();
  const review = {
    ...shared,
    eventId: "second",
    type: "GATE_REVIEW",
    submissionEventId: "first",
    reviewedCommit,
    reviewCommit,
    evidence: { [report]: sha("report") },
    gate: "Technical",
    round: "R01",
    reviewer: "review",
    result: "PENDING",
    issues: [],
    reportUrl: "https://example.org/blob/" + reviewCommit + "/" + report,
  };
  put(join(repo, "proof.txt"), "test");
  put(join(repo, "rules.md"), "rules");
  const events = { schemaVersion: "1", pathBase: "repository", events: [first, review] };
  const log = join(repo, "events.json");
  put(log, JSON.stringify(events));
  return { root, log, events, first, review, a, m, r, bytes };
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
  const { events, first, review } = synthetic(temp(t));
  const ok = { ...review, result: "PASS", status: { ...review.status, Technical: "PASS" } };
  const fail = {
    ...review,
    eventId: "third",
    result: "FAIL",
    round: "R02",
    status: { ...review.status, Technical: "FAIL", Asset: "CHANGES_REQUIRED" },
  };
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
  const { root, log, events, first, review } = synthetic(repo);
  const { a, files } = inspectBundle(root);
  const ok = { ...review, result: "PASS", status: { ...review.status, Technical: "PASS" } };
  const fail = {
    ...review, eventId: "other", result: "FAIL",
    status: { ...review.status, Technical: "FAIL", Asset: "CHANGES_REQUIRED" },
  };
  function check(...rows: object[]) {
    put(log, JSON.stringify({ ...events, events: [first, ...rows] }));
    return bindings(repo, log, a, files).latest.Technical;
  }
  assert.equal(check(ok, { ...fail, round: "R02" }), "FAIL");
  assert.throws(() => check(fail, ok), /Конфликт/);
  for (const status of ["OPEN", "open", "OPЕN"])
    assert.throws(() => check({ ...ok, issues: [{ id: "1", priority: "P1", status, note: "test" }] }));
  const missing = "f".repeat(40);
  const local = { "proof.txt": sha("test") };
  for (const change of [
    { evidence: local },
    { evidence: { "docs/reviews/REVIEW-001-ARTISTIC.md": sha("report") } },
    { reviewCommit: missing, evidence: local },
    { reviewCommit: missing, reportUrl: review.reportUrl.replace(review.reviewCommit, missing) },
    { reviewedCommit: missing },
    { reviewedCommit: first.reviewBase },
    { reportUrl: review.reportUrl.replace("TECHNICAL", "ARTISTIC") },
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
    stats, hierarchy, blender: "test", build: "test", input: m.sha256,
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
