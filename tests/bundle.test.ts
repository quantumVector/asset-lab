import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  renameSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { PNG } from "pngjs";
import { journal, relativePath, manifest, metrics, recipe } from "../packages/asset-schema/index.ts";
import { inspectBundle, bindings, verifyMetrics } from "../packages/asset-pipeline/bundle.ts";
import { frames } from "../packages/asset-pipeline/frames.ts";
import { fixture } from "./fixture.ts";

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const commit = "a".repeat(40);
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
  const review = {
    ...shared,
    eventId: "second",
    type: "GATE_REVIEW",
    submissionEventId: "first",
    reviewedCommit: commit,
    reviewCommit: commit,
    gate: "Technical",
    round: "R01",
    reviewer: "review",
    result: "PENDING",
    issues: [],
    reportUrl: "https://example.org/proof",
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

test("контроль кадров, разность и отсутствие пары", (t) => {
  const dir = temp(t),
    a = join(dir, "a"),
    b = join(dir, "b");
  function write(root: string, red: number) {
    const data = image(red);
    put(join(root, "renders/light/view.png"), data);
    put(
      join(root, "checks/light-frames.json"),
      JSON.stringify({ light: 1, files: { "view.png": sha(data) } }),
    );
  }
  write(a, 0);
  write(b, 0);
  assert.equal(frames(a, b, { light: 1 }, dir).pixels, 1);
  write(b, 7);
  const [row] = frames(a, b, { light: 1 }, dir).rows;
  assert.deepEqual([row.changed, row.max, row.pixelEqual], [1, 7, false]);
  assert(existsSync(row.difference!));
  renameSync(join(b, "renders/light/view.png"), join(b, "bad.png"));
  assert.throws(() => frames(a, b, { light: 1 }, dir));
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
