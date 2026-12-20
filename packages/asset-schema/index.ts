import { id, version, sha256 } from "./identity.ts";
import { z } from "zod";
import { surface } from "./surface.ts";

export { id, version, sha256 };

const text = z.string().trim().min(1);
const nat = z.int().nonnegative();
const positive = z.int().positive();
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const size = z.tuple([positive, positive]);
const commit = z.string().regex(/^[a-f0-9]{40}$/);
export const relativePath = z
  .string()
  .refine(
    (path) => path.split("/").every((s) => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith(".")),
    "Ожидается относительный путь без пустых, скрытых и родительских компонентов",
  );
const hashes = z.record(relativePath, sha256);
const identity = { id, version, revision: text };
const paths = z.strictObject({
  source: relativePath,
  recipe: relativePath,
  glb: relativePath,
  preview: relativePath,
  metrics: relativePath,
});

export const manifest = z
  .strictObject({
    schemaVersion: z.literal("1"),
    ...identity,
    title: text,
    description: text,
    category: text,
    purpose: text,
    style: text,
    author: text,
    attribution: text,
    units: z.literal("m"),
    pivot: z.strictObject({ origin: vec3, purpose: text, blender: text, glTF: text }),
    license: text.nullable().optional(),
    rights: z.strictObject({ status: text, distribution: z.boolean(), scope: text }),
    provenance: z.object({
      origin: text,
      model: text,
      textures: text,
      preview: text,
      external_resources: z.array(z.object({ author: text, source: text, license: text, permissions: text })),
    }),
    paths,
    files: z.record(relativePath, z.strictObject({ sha256, bytes: positive })),
  })
  .refine(
    (a) =>
      a.paths.source === `source/${a.id}.blend` &&
      a.paths.recipe === "source/recipe.json" &&
      a.paths.glb === `exports/${a.id}.glb` &&
      a.paths.preview === `previews/${a.id}.png` &&
      a.paths.metrics === "reports/metrics.json" &&
      Object.values(a.paths).every((p) => Object.hasOwn(a.files, p)) &&
      !Object.hasOwn(a.files, "asset.json") &&
      new Set(Object.keys(a.files).map((p) => p.toLowerCase())).size === Object.keys(a.files).length,
    "Пути комплекта",
  );

const preview = z.object({ width: positive, height: positive, rgb8_sha256: sha256 });
const settings = z.record(text, z.union([z.boolean(), z.number(), text]));
const parts = z.array(text).min(1).refine((names) => new Set(names).size === names.length, "Повтор детали");
export const recipe = z.looseObject({
  schema: z.literal("1"),
  ...identity,
  task: text,
  author: text,
  date: z.iso.date(),
  git_base: commit,
  source_sha256: hashes,
  tools: z.looseObject({ blender: text }),
  master: z.object({
    path: relativePath,
    sha256,
    scene: text,
    root: text,
    collection: text,
    parts,
  }),
  glTF_scene: nat,
  export: settings,
  reimport: settings,
  manual_steps: z.array(text),
  render: z.looseObject({ resolution: size, samples: positive, seed: nat, engine: text }),
  expected_glb_sha256: z.record(id, sha256).refine((d) => !!d.baseline && !!d.final),
  expected_preview: preview,
});

const counts = z.tuple([positive, positive, positive, positive]);

export const sceneStats = z.object({
  scene: text,
  root: text,
  objects: parts,
  materials: z.array(text),
  collection: z.array(text),
  images: z.record(text, z.object({ sha256, size, space: text })),
  pivot_m: vec3,
  vertices: positive,
  triangles: nat,
  xyz_m: vec3,
  bounds: z.tuple([vec3, vec3]),
}).refine((s) => s.vertices >= 3 * s.objects.length && s.triangles >= s.objects.length &&
  s.vertices <= 3 * s.triangles, "Невозможные размеры деталей");
const primitive = z.looseObject({
  material: text.nullable(),
  min_area_m2: z.number().nonnegative().nullable(),
  min_normal_dot: z.number().nullable().optional(),
  min_uv_area: z.number().nullable().optional(),
  mesh: nat,
  primitive: nat,
  mode: nat.max(6),
  N: positive,
  T: nat,
  POSITION: positive,
  indexed: z.boolean(),
  repeated: nat,
  degenerate: nat,
});
export const metrics = z
  .looseObject({
    ...identity,
    tool: text,
    result: z.literal("VALID_LOCAL_PROFILE"),
    sha256,
    bytes: positive,
    json_bytes: positive,
    bin_bytes: nat,
    geometry_bytes: nat,
    png_bytes: nat,
    pad_bytes: nat,
    samplers: z.array(z.record(text, z.unknown())),
    texels: nat,
    mip_texels: nat,
    estimate_bytes: z.object({ RGB8: nat, RGBA8: nat, RGB8_mips: nat, RGBA8_mips: nat }),
    scene: nat,
    root: text,
    nodes: positive,
    mesh_nodes: positive,
    positions: positive,
    unique_meshes: positive,
    mesh_primitives: positive,
    unique_triangles: nat,
    scene_triangles: nat,
    all_visible_one_pass: nat,
    measured_draw_calls: z.null(),
    axes: z.literal("glTF XYZ, m"),
    bounds: z.tuple([vec3, vec3]),
    dimensions: vec3,
    modes: z.array(nat).length(7),
    accessors: positive,
    bufferViews: positive,
    extensions: z.array(text),
    materials: z.array(z.looseObject({ name: text })),
    textures: nat,
    images: z.record(
      text,
      z.looseObject({ bytes: positive, sha256, size, space: text, rgb8_sha256: sha256 }),
    ),
    source: z.object({
      sha256,
      scene: text,
      vertices: positive,
      object_names: parts,
      counts,
      uv: z.record(text, z.object({
        triangles: nat, degenerate: nat, overlaps: nat, inverted: nat.optional(), within_pairs: nat.optional(),
      }).refine((u) =>
        u.degenerate + (u.inverted ?? 0) <= u.triangles &&
        u.overlaps <= (u.within_pairs ?? Infinity) &&
        (u.within_pairs ?? u.overlaps) <= u.triangles * (u.triangles - 1) / 2,
        "Невозможные счётчики UV",
      )),
    }),
    primitives: z.array(primitive),
    preview,
    roundtrip: z.object({ glb: sha256, settings, stats: sceneStats }),
    geometry: z.looseObject({ glb: sha256 }),
    surfaces: z.looseObject({ glb: sha256 }),
  })
  .refine(
    (m) =>
      [m.geometry, m.roundtrip, m.surfaces].every((x) => x.glb === m.sha256) &&
      m.json_bytes + m.bin_bytes + 28 === m.bytes &&
      m.geometry_bytes + m.png_bytes + m.pad_bytes === m.bin_bytes &&
      m.primitives.length === m.mesh_primitives &&
      m.primitives.reduce((n, p) => n + p.T, 0) === m.unique_triangles &&
      m.modes.reduce((a, b) => a + b, 0) === m.mesh_primitives &&
      m.primitives.every((p) => p.repeated <= p.degenerate && p.degenerate <= p.T) &&
      m.source.counts[0] === m.source.vertices &&
      surface(m.source.counts, m.source.object_names.length) &&
      m.source.counts[3] === m.scene_triangles &&
      (!Object.keys(m.source.uv).length ||
        Object.values(m.source.uv).reduce((sum, u) => sum + u.triangles, 0) === m.source.counts[3]) &&
      m.mesh_nodes <= m.nodes &&
      m.roundtrip.stats.objects.length === m.mesh_nodes &&
      m.roundtrip.stats.root === m.root &&
      m.roundtrip.stats.triangles === m.scene_triangles,
    "Несогласованные метрики",
  );

const result = z.enum(["PENDING", "FAIL", "PASS"]);
const gate = z.enum(["Technical", "Artistic", "Web"]);
const event = {
  eventId: text,
  date: z.iso.date(),
  author: text,
  assetId: id,
  assetVersion: version,
  revision: text,
  assetSha256: sha256,
  glbSha256: sha256,
  evidence: hashes.refine((x) => Object.keys(x).length > 0),
  criteria: hashes,
  status: z.strictObject({
    Technical: result,
    Artistic: result.or(z.literal("OWNER_ACCEPTED")),
    Web: result,
    Asset: z.enum(["IN_REVIEW", "CHANGES_REQUIRED", "AWAITING_WEB", "READY_FOR_APPROVAL", "APPROVED"]),
  }),
};
export const submission = z.strictObject({
  ...event,
  type: z.literal("FIRST_SUBMISSION"),
  reviewBase: commit,
  manifest: relativePath,
  glb: relativePath,
  task: relativePath,
  criteriaByGate: z.record(gate, z.array(relativePath).min(1)),
  targetBuild: text.nullable(),
  webLoadedSha256: z.null(),
  verdicts: z.array(z.never()),
  userApproval: z.null(),
  distributionAuthorized: z.literal(false),
  immutable: z.literal(true),
});
export const review = z.strictObject({
  ...event,
  type: z.literal("GATE_REVIEW"),
  submissionEventId: text,
  reviewedCommit: commit,
  reviewCommit: commit,
  gate,
  round: z.string().regex(/^R(?:0[1-9]|[1-9]\d+)$/),
  reviewer: text,
  result,
  issues: z.array(
    z.object({ id: text, priority: z.enum(["P0", "P1", "P2", "P3"]), status: z.enum(["OPEN", "CLOSED"]), note: text }),
  ),
  reportUrl: z.url(),
  targetBuild: text.optional(),
  webLoadedSha256: sha256.nullable().optional(),
});
export type Review = z.infer<typeof review>;

export function reportPath(e: Review) {
  const url = URL.parse(e.reportUrl);
  const reports = Object.keys(e.evidence).filter((path) =>
    /^docs\/reviews\/REVIEW-[^/]+\.md$/.test(path) &&
    path.endsWith("-" + e.gate.toUpperCase() + ".md") &&
    url?.protocol === "https:" && !url.search && !url.hash &&
    url.pathname.endsWith("/blob/" + e.reviewCommit + "/" + path),
  );
  return reports.length === 1 ? reports[0] : undefined;
}

// Замечание старого ревью о правах, которое учитывается в DISTRIBUTION.
function historicalRightsNote(verdict: Review, issueId: string) {
  return verdict.eventId === "R-TASK-018-windmill-a-v001-technical-r01" &&
    verdict.reviewCommit === "72c67798e90a532675b9478008fc0553bc6d83b4" &&
    issueId === "R018-T01";
}

// Отдельные события не меняют первую передачу и результаты прошедших раундов.
const target = { ...event, submissionEventId: text, targetBuild: sha256 };
const build = z.strictObject({ ...target, type: z.literal("TARGET_BUILD") });
export const webCriteriaPath = "docs/WEB_QUALITY_GATE.md";
const webCriteriaUpdate = z.strictObject({
  ...event, type: z.literal("WEB_CRITERIA_UPDATE"), submissionEventId: text, criteriaCommit: commit,
});
const ownerAccepted = z.strictObject({
  ...event, type: z.literal("OWNER_ACCEPTED"), submissionEventId: text,
});
const technicalCheck = z.strictObject({
  ...event, type: z.literal("TECHNICAL_SELF_CHECK"), submissionEventId: text,
  report: relativePath.regex(/^work\/pipeline\/[a-z0-9-]+\/report\.json$/),
});
const browserCheck = z.strictObject({
  ...target, type: z.literal("BROWSER_CHECK"), webLoadedSha256: sha256,
  browser: text, frame: relativePath.regex(/^work\/.+\.png$/),
});
const approval = z.strictObject({
  ...target, type: z.literal("ASSET_APPROVAL"), userApproval: z.literal(true),
  reviews: z.record(gate, text),
});
const httpsUrl = z.url({ protocol: /^https$/ }).regex(/^https:\/\/[^/\s\\][^\s\\]*$/i);
const permission = z.strictObject({
  ...target, type: z.literal("DISTRIBUTION"), distributionAuthorized: z.boolean(),
  approvalEventId: text.optional(), rightsConfirmed: z.literal(true).optional(), url: httpsUrl.optional(),
}).refine((e) => e.approvalEventId
  ? e.rightsConfirmed === undefined && e.url === undefined
  : !!e.url && (!e.distributionAuthorized || e.rightsConfirmed === true),
"Для нового выпуска нужны подтверждение прав и URL площадки");
const publication = z.strictObject({
  ...target, type: z.literal("PUBLICATION"), distributionEventId: text,
  url: httpsUrl,
});

export const journal = z
  .strictObject({
    schemaVersion: z.literal("1"),
    pathBase: z.literal("repository"),
    events: z.array(z.discriminatedUnion("type", [
      submission, review, build, webCriteriaUpdate, ownerAccepted, technicalCheck, browserCheck,
      approval, permission, publication,
    ])).min(1),
  })
  .superRefine(({ events }, ctx) => {
    const seen = new Set<string>();
    const previous = new Map<string, Review>();
    const checkIds = new Map<string, string>();
    const ownerAcceptances = new Map<string, string>();
    const approvals = new Map<string, string>();
    const permissions = new Map<string, z.infer<typeof permission>>();
    const reports = new Set<string>();
    const states = new Map<string, z.infer<typeof submission>>();
    for (const [i, e] of events.entries()) {
      const fail = (message: string) => ctx.addIssue({ code: "custom", path: ["events", i], message });
      if (seen.has(e.eventId) || (i && events[i - 1].date > e.date)) fail("ID или дата события");
      seen.add(e.eventId);
      const key = `${e.assetId}/${e.assetVersion}`;
      if (e.type !== "PUBLICATION") permissions.delete(key);
      if (e.type === "FIRST_SUBMISSION") {
        if (
          states.has(key) ||
          e.status.Asset !== "IN_REVIEW" ||
          e.manifest !== `catalog/${key}/asset.json` ||
          e.glb !== `catalog/${key}/exports/${e.assetId}.glb` ||
          gate.options.some(
            (g) => e.status[g] !== "PENDING" || new Set(e.criteriaByGate[g]).size !== e.criteriaByGate[g].length ||
              e.criteriaByGate[g].some((p) => !Object.hasOwn(e.criteria, p)),
          )
        )
          fail("Регистрация");
        states.set(key, structuredClone(e));
        continue;
      }
      const s = states.get(key);
      if (
        !s ||
        s.eventId !== e.submissionEventId ||
        s.assetSha256 !== e.assetSha256 ||
        s.glbSha256 !== e.glbSha256 ||
        s.revision !== e.revision
      ) {
        fail("Ссылка на передачу");
        continue;
      }
      if (e.type === "WEB_CRITERIA_UPDATE") {
        const digest = e.criteria[webCriteriaPath];
        const expected = { ...s.criteria, [webCriteriaPath]: digest };
        if (!digest || digest === s.criteria[webCriteriaPath] ||
          Object.keys(expected).length !== Object.keys(e.criteria).length ||
          Object.entries(expected).some(([path, value]) => value !== e.criteria[path]) ||
          s.criteriaByGate.Technical.includes(webCriteriaPath) || s.criteriaByGate.Artistic.includes(webCriteriaPath)) {
          fail("Новая версия критериев Web");
          continue;
        }
        s.criteria = e.criteria;
        if (!s.criteriaByGate.Web.includes(webCriteriaPath)) s.criteriaByGate.Web.push(webCriteriaPath);
        s.status.Web = "PENDING";
        approvals.delete(key);
      } else if (e.type !== "GATE_REVIEW") {
        if (Object.keys(e.criteria).length !== Object.keys(s.criteria).length ||
            Object.keys(s.criteria).some((p) => s.criteria[p] !== e.criteria[p])) fail("Критерии решения");
        if (e.type === "TARGET_BUILD") {
          if (s.targetBuild === e.targetBuild) fail("Повтор сборки");
          s.targetBuild = e.targetBuild;
          s.status.Web = "PENDING";
          approvals.delete(key);
        } else if (e.type === "OWNER_ACCEPTED") {
          const artistic = previous.get(key + "/Artistic");
          if (artistic?.issues.some((issue) => issue.status === "OPEN" && issue.priority === "P0"))
            fail("Открытое замечание P0");
          ownerAcceptances.set(key, e.eventId);
          s.status.Artistic = "OWNER_ACCEPTED";
          approvals.delete(key);
        } else if (e.type === "TECHNICAL_SELF_CHECK" || e.type === "BROWSER_CHECK") {
          const g = e.type === "TECHNICAL_SELF_CHECK" ? "Technical" : "Web";
          const direction = key + "/" + g;
          const verdict = previous.get(direction);
          if (s.status[g] === "FAIL" || verdict?.issues.some((issue) =>
            issue.status === "OPEN" && issue.priority !== "P3" && !historicalRightsNote(verdict, issue.id)))
            fail("Открытое замечание или FAIL направления " + g);
          if (e.type === "BROWSER_CHECK" &&
              (s.targetBuild !== e.targetBuild || e.glbSha256 !== e.webLoadedSha256 ||
                !s.criteriaByGate.Web.includes(webCriteriaPath))) fail("Сборка, критерии или загруженный GLB");
          checkIds.set(direction, e.eventId);
          s.status[g] = "PASS";
          approvals.delete(key);
        } else {
          if (s.targetBuild !== e.targetBuild || s.status.Technical !== "PASS" || s.status.Web !== "PASS" ||
              (s.status.Artistic !== "PASS" && s.status.Artistic !== "OWNER_ACCEPTED"))
            fail("Нужны Technical и Web PASS и действующая художественная приёмка");
          if (e.type === "ASSET_APPROVAL") {
            if (gate.options.some((g) => {
              const ownerEventId = g === "Artistic" ? ownerAcceptances.get(key) : undefined;
              const direction = key + "/" + g;
              return (ownerEventId ?? checkIds.get(direction) ?? previous.get(direction)?.eventId) !== e.reviews[g];
            }))
              fail("Утверждение требует действующих оснований приёмки");
            approvals.set(key, e.eventId);
          } else if (e.type === "DISTRIBUTION") {
            if (e.approvalEventId) {
              if (approvals.get(key) !== e.approvalEventId) fail("Нет действующего утверждения");
              const technical = previous.get(key + "/Technical");
              if (technical?.issues.some((issue) => historicalRightsNote(technical, issue.id)))
                fail("Требуется подтверждение прав владельцем");
            } else {
              approvals.delete(key);
              if (e.distributionAuthorized) approvals.set(key, e.eventId);
            }
            if (e.distributionAuthorized) permissions.set(key, e);
          } else {
            const grant = permissions.get(key);
            if (grant?.eventId !== e.distributionEventId || (grant.url && grant.url !== e.url))
              fail("Нет действующего разрешения выпуска для этого URL");
          }
        }
      } else {
        approvals.delete(key);
        const direction = key + "/" + e.gate;
        checkIds.delete(direction);
        const prior = previous.get(direction);
        if (prior && (e.round.length < prior.round.length ||
            (e.round.length === prior.round.length && e.round <= prior.round)))
          fail("Конфликт или возврат к прежнему раунду");
        previous.set(direction, e);
        const path = reportPath(e);
        if (!path) fail("Нет отчёта направления по ссылке на проверку");
        else if (reports.has(e.evidence[path])) fail("Повтор заключения");
        else reports.add(e.evidence[path]);
        const issues = new Map(e.issues.map((issue) => [issue.id, issue]));
        if (issues.size !== e.issues.length) fail("Повтор замечания");
        for (const issue of prior?.issues ?? []) {
          if (issue.status !== "OPEN" || issue.priority === "P3") continue;
          if (issues.get(issue.id)?.priority !== issue.priority)
            fail("Нет решения по открытому замечанию " + issue.id);
        }
        const criteria = s.criteriaByGate[e.gate];
        if (
          criteria.length !== Object.keys(e.criteria).length ||
          criteria.some((p) => e.criteria[p] !== s.criteria[p])
        )
          fail("Критерии");
        if (
          e.gate === "Web" &&
          (!e.targetBuild ||
            e.targetBuild !== s.targetBuild ||
            e.webLoadedSha256 === undefined ||
            (e.webLoadedSha256 !== e.glbSha256 && e.result !== "FAIL"))
        )
          fail("Сборка или загруженный GLB");
        if (e.gate === "Artistic" &&
            e.issues.some((issue) => issue.status === "OPEN" && issue.priority === "P0"))
          ownerAcceptances.delete(key);
        if (e.gate !== "Artistic" || !ownerAcceptances.has(key)) s.status[e.gate] = e.result;
      }
      const expected = approvals.has(key) ? "APPROVED" : gate.options.some((g) => s.status[g] === "FAIL")
        ? "CHANGES_REQUIRED"
        : s.status.Technical === "PASS" && (s.status.Artistic === "PASS" || s.status.Artistic === "OWNER_ACCEPTED")
          ? s.status.Web === "PASS"
            ? "READY_FOR_APPROVAL"
            : "AWAITING_WEB"
          : "IN_REVIEW";
      if (gate.options.some((g) => s.status[g] !== e.status[g]) || e.status.Asset !== expected)
        fail("Последний результат");
      if (e.type !== "GATE_REVIEW") continue;
      for (const issue of e.issues) {
        if (issue.status !== "OPEN" || issue.priority === "P3") continue;
        if (e.result === "PASS" || (e.result === "PENDING" && issue.priority !== "P2"))
          fail("Результат несовместим с открытым замечанием " + issue.id);
      }
    }
  });

export type Asset = z.infer<typeof manifest>;
export type Recipe = z.infer<typeof recipe>;
export type Metrics = z.infer<typeof metrics>;
export type Journal = z.infer<typeof journal>;

const matrix = z.array(z.array(z.number()).length(4)).length(4);
const view = z.object({
  matrix,
  scale: z.number().positive(),
  light: vec3,
  energy: z.number(),
  world: vec3,
  resolution: size,
});
function connected(
  root: string, objects: string[], hierarchy: Record<string, { parent: string | null }>,
) {
  const names = new Set([root, ...objects]);
  if (Object.keys(hierarchy).length !== names.size || hierarchy[root]?.parent !== null) return false;
  const reached = new Set([root]);
  for (const part of objects) {
    const path = new Set<string>();
    let name = part;
    while (!reached.has(name)) {
      if (path.has(name) || !names.has(name) || !Object.hasOwn(hierarchy, name)) return false;
      path.add(name);
      const parent = hierarchy[name].parent;
      if (parent === null) return false;
      name = parent;
    }
    for (const item of path) reached.add(item);
  }
  return true;
}

export const blenderReport = z
  .object({
    blender: text,
    build: text,
    input: sha256,
    stats: sceneStats,
    counts,
    hierarchy: z.record(text, z.object({ parent: text.nullable(), matrix })),
    coverage: z.record(z.string(), z.object({ faces: nat, uv: nat, normals: nat })),
    glb: sha256.optional(),
    views: z.strictObject({ front: view, back: view }).optional(),
  })
  .refine(
    (r) =>
      surface(r.counts, r.stats.objects.length) &&
      r.counts[0] === r.stats.vertices && r.counts[3] === r.stats.triangles &&
      connected(r.stats.root, r.stats.objects, r.hierarchy) &&
      Object.keys(r.coverage).every((name) => !name || r.stats.materials.includes(name)) &&
      Object.values(r.coverage).reduce((total, c) => total + c.faces, 0) === r.stats.triangles &&
      Object.values(r.coverage).every(
        (c) => c.faces > 0 && c.normals === 3 * c.faces && (c.uv === 0 || c.uv === 3 * c.faces),
      ),
    "Неполные измерения сцены",
  );
