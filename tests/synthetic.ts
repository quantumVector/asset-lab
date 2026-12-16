import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { PNG } from "pngjs";
import { fixture } from "./fixture.ts";

export const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

export function put(path: string, bytes: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}
export function image(red = 0) {
  const png = new PNG({ width: 1, height: 1 });
  png.data.set([red, 0, 0, 255]);
  return PNG.sync.write(png);
}

export function synthetic(repo: string, distributable = false) {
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
    license: distributable ? "test" : null,
    rights: { status: distributable ? "test" : "local", distribution: distributable, scope: "test" },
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
