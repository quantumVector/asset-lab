import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { prepareCatalog } from "@assetlab/asset-pipeline/catalog";
import { bindings, inspectBundle, inventory } from "../../packages/asset-pipeline/bundle.ts";
import { journal, webCriteriaPath } from "../../packages/asset-schema/index.ts";
import { appId } from "../../tools/web/release.ts";
import { put, sha, synthetic } from "../synthetic.ts";

const temp = mkdtempSync(join(tmpdir(), "asset-web-"));
const buildId = sha("build");
const other = sha("other");
afterAll(() => rmSync(temp, { recursive: true, force: true }));

function setup(allowed = true) {
  const repo = mkdtempSync(join(temp, "repo-"));
  const data = synthetic(repo, allowed);
  const { first } = data;
  const row = { id: "tile", version: "v002", assetSha256: first.assetSha256 };
  const list = join(repo, "catalog/public.json");
  const log = join(repo, "catalog/acceptance.json");
  const out = join(repo, "output");
  put(log, JSON.stringify(data.events));
  put(list, JSON.stringify([row]));
  put(join(repo, "work/candidates.json"), JSON.stringify([row]));
  const run = (mode: "public" | "local" = "public", target = buildId) =>
    prepareCatalog(repo, out, mode, target);
  return { ...data, repo, list, row, out, log, run };
}

test("пустой список не требует журнала или локальных материалов", () => {
  const repo = mkdtempSync(join(temp, "empty-"));
  put(join(repo, "catalog/public.json"), "[]");
  const out = join(repo, "out");
  expect(prepareCatalog(repo, out, "public", buildId)).toEqual({ assets: [], buildId });
  expect(Object.keys(inventory(out))).toEqual(["index.json"]);
});

test("идентификатор фиксирует путь и байты приложения отдельно от отбора", () => {
  const root = mkdtempSync(join(temp, "shell-"));
  put(join(root, "index.html"), "a");
  put(join(root, "404.html"), "b");
  const before = appId(root);
  put(join(temp, "public.json"), "[]");
  expect(appId(root)).toBe(before);
  put(join(root, "index.html"), "c");
  expect(appId(root)).not.toBe(before);
  put(join(root, "recipe.json"), "{}");
  expect(() => appId(root)).toThrow(/Посторонний/);
});

test("локальный кандидат без лицензии не попадает в пустой публичный набор", () => {
  const d = setup(false);
  put(d.list, "[]");
  expect(d.run("local").assets[0].license).toBeNull();
  expect(prepareCatalog(d.repo, join(d.repo, "public"), "public", buildId).assets).toEqual([]);
  expect(() => d.run()).toThrow(/EEXIST/);
});

test.each([
  ["дубликат", (d) => put(d.list, JSON.stringify([d.row, d.row])), /Повтор версии/],
  ["повтор ключа", (d) => put(d.list, '[{"id":"x","id":"y"}]'), /Повтор ключа/],
  ["выход за версию", (d) => put(d.list, JSON.stringify([{ ...d.row, id: "../tile" }])), /id/],
  ["неверная схема", (d) => put(join(d.root, "asset.json"), "{}"), /schemaVersion/],
  ["путь источника", (d) => put(join(d.root, "asset.json"), JSON.stringify({
    ...d.a, paths: { ...d.a.paths, source: "../tile.blend" },
  })), /source/],
  ["хеш записи", (d) => put(d.list, JSON.stringify([{ ...d.row, assetSha256: other }])), /SHA-256 asset/],
  ["пропуск", (d) => rmSync(join(d.root, d.a.paths.recipe)), /Отсутствует/],
  ["подмена GLB", (d) => put(join(d.root, d.a.paths.glb), Buffer.alloc(d.bytes.length)), /SHA-256/],
  ["лишний файл", (d) => put(join(d.root, "debug.txt"), "x"), /Лишний/],
  ["символическая ссылка", (d) => {
    const path = join(d.repo, "catalog/tile");
    renameSync(path, join(d.repo, "copy"));
    symlinkSync(join(d.repo, "copy"), path);
  }, /Ссылка/],
  ["нет доказательства", (d) => rmSync(join(d.repo, "proof.txt")), /ENOENT/],
  ["нет решения", () => {}, /Нет разрешения/],
] satisfies [string, (data: ReturnType<typeof setup>) => void, RegExp][])("R06 · %s", (_, change, reason) => {
  const d = setup();
  change(d);
  expect(() => d.run()).toThrow(reason);
});

test("самопроверка и открытие в браузере допускают выпуск без документов ревью", () => {
  const d = setup(false);
  put(join(d.repo, webCriteriaPath), "WEB-03");
  d.git("add", webCriteriaPath);
  const criteria = { ...d.first.criteria, [webCriteriaPath]: sha("WEB-03") };
  const task = "work/tile/result.md";
  const record = d.first.assetSha256 + "\n" + d.first.glbSha256;
  put(join(d.repo, task), record);
  const first = {
    ...d.first, criteria, reviewBase: d.snapshot(), task, targetBuild: buildId,
    evidence: { [task]: sha(record) },
    criteriaByGate: { ...d.first.criteriaByGate, Web: [webCriteriaPath] },
  };
  const { date, assetId, assetVersion, revision, assetSha256, glbSha256 } = first;
  const shared = { date, assetId, assetVersion, revision, assetSha256, glbSha256,
    submissionEventId: first.eventId, author: "test", criteria };
  const checkDir = "work/pipeline/self-check/";
  const report = checkDir + "report.json";
  const evidence = (path: string, value: unknown) => {
    const content = JSON.stringify(value);
    put(join(d.repo, path), content);
    return { [path]: sha(content) };
  };
  const steps = ["snapshot", "bundle", "journal", "glb", "export", "reproduce", "optimization",
    "import", "controls", "frames", "unchanged"];
  const reportData = {
    summary: { exit: 0, report }, expected: steps,
    rows: steps.map((id) => ({ id, status: "PASS", detail: checkDir + id + ".json" })),
  };
  const snapshot = { files: inventory(d.root) };
  const technical = {
    ...shared, eventId: "tech", type: "TECHNICAL_SELF_CHECK", report,
    status: { ...first.status, Technical: "PASS" },
    evidence: {
      ...evidence(report, reportData),
      ...evidence(checkDir + "snapshot.json", snapshot),
      ...evidence(checkDir + "unchanged.json", snapshot),
      ...evidence(checkDir + "journal.json", { event: first.eventId, criteria }),
    },
  };
  function decision<T extends { eventId: string }>(entry: T) {
    return { ...entry, evidence: evidence("work/" + entry.eventId + ".json", entry) };
  }
  const owner = decision({ ...shared, eventId: "owner", type: "OWNER_ACCEPTED",
    status: { ...technical.status, Artistic: "OWNER_ACCEPTED", Asset: "AWAITING_WEB" } });
  const frame = "work/frame.png";
  const frameBytes = readFileSync(join(d.root, d.a.paths.preview));
  put(join(d.repo, frame), frameBytes);
  const check = decision({ ...shared, eventId: "web", type: "BROWSER_CHECK", targetBuild: buildId,
    webLoadedSha256: glbSha256, browser: "Test Browser, 1280×720", frame,
    status: { ...owner.status, Web: "PASS", Asset: "READY_FOR_APPROVAL" } });
  check.evidence[frame] = sha(frameBytes);
  const approvedStatus = { ...check.status, Asset: "APPROVED" };
  const permission = decision({ ...shared, eventId: "permit", type: "DISTRIBUTION", targetBuild: buildId,
    status: approvedStatus, distributionAuthorized: true, rightsConfirmed: true, url: "https://assetlab.example/" });
  const rows = [first, technical, owner, check, permission];
  const pack = (name: string, events: unknown[], mode: "local" | "public" = "public") => {
    put(d.log, JSON.stringify({ ...d.events, events }));
    const out = join(d.repo, name);
    const index = prepareCatalog(d.repo, out, mode, buildId);
    return { index, files: Object.keys(inventory(out)).sort() };
  };
  expect(pack("candidate", [first, technical], "local").index.assets[0].glbSha256).toBe(glbSha256);
  const published = pack("published", rows);
  expect(published.index.assets[0].license).toBeNull();
  expect(published.files).toEqual(["index.json", "tile/v002/tile.glb", "tile/v002/tile.png"]);
  const withoutRights = { ...permission, rightsConfirmed: undefined };
  expect(() => pack("missing-rights", [...rows.slice(0, -1), withoutRights])).toThrow(/подтверждение прав/);
  const publication = decision({ ...shared, eventId: "published", type: "PUBLICATION",
    targetBuild: buildId, status: approvedStatus, distributionEventId: permission.eventId, url: permission.url });
  expect(pack("after-publication", [...rows, publication])).toEqual(published);
  expect(() => pack("wrong-site", [...rows, { ...publication, url: "https://other.example/" }]))
    .toThrow(/для этого URL/);
  expect(() => pack("pending", rows.slice(0, -1))).toThrow(/Нет разрешения/);
  expect(() => pack("wrong-hash", rows.map((e) => e === check ? { ...check, webLoadedSha256: other } : e)))
    .toThrow(/загруженный GLB/);
  expect(() => pack("wrong-build", rows.map((e) => e === check ? { ...check, targetBuild: other } : e)))
    .toThrow(/Сборка/);
  const failed = { ...technical, evidence: { ...technical.evidence,
    ...evidence(report, { ...reportData, summary: { ...reportData.summary, exit: 1 } }) } };
  expect(() => pack("failed", rows.map((e) => e === technical ? failed : e))).toThrow(/самопроверка/);
});

// Настоящие коммиты и документы по контракту TASK-005 внутри временного репозитория.
type GateResult = "PASS" | "FAIL" | "PENDING";

function approved({ acceptAsIs = false, allowed = true,
  technicalResult = "PASS", webResult = "PASS",
}: { acceptAsIs?: boolean; allowed?: boolean; technicalResult?: GateResult; webResult?: GateResult } = {}) {
  const d = setup(allowed);
  const { first, review, git, repo, snapshot } = d;
  const shared = {
    date: first.date, author: "owner", assetId: "tile", assetVersion: "v002", revision: "A",
    assetSha256: first.assetSha256, glbSha256: first.glbSha256, submissionEventId: "first",
    criteria: first.criteria,
  };
  const target = { ...shared, type: "TARGET_BUILD", targetBuild: buildId, eventId: "build",
    status: first.status, evidence: first.evidence };
  const status = { ...first.status };
  function reviewGate(gate: "Technical" | "Artistic" | "Web", asset: string, result: GateResult = "PASS") {
    const { author, date, ...identity } = shared;
    const verdict = {
      ...identity, gate, result, round: "R01", reviewer: "review",
      issues: result === "FAIL"
        ? [gate === "Artistic"
          ? { id: "A01", priority: "P1", status: "OPEN", note: "Сходство с чужим дизайном" }
          : { id: "T01", priority: "P0", status: "OPEN", note: "Контрольный блокер" }]
        : [],
      reviewedCommit: review.reviewedCommit,
      ...(gate === "Web" && { targetBuild: buildId, webLoadedSha256: first.glbSha256 }),
    };
    const path = "docs/reviews/REVIEW-002-" + gate.toUpperCase() + ".md";
    const document = [`**${gate} Quality Gate · ${result}** · R01`, "```assetlab-review",
      JSON.stringify(verdict), "```"].join("\n");
    put(join(repo, path), document);
    git("add", path);
    const reviewCommit = snapshot();
    Object.assign(status, { [gate]: result });
    return {
      ...verdict, author, date, type: "GATE_REVIEW", eventId: gate, reviewCommit,
      evidence: { [path]: sha(document) }, status: { ...status, Asset: asset },
      reportUrl: "https://example.org/blob/" + reviewCommit + "/" + path,
    };
  }
  function documented<T extends { eventId: string }>(event: T) {
    const path = event.eventId + ".json";
    const bytes = JSON.stringify(event);
    put(join(repo, path), bytes);
    return { ...event, evidence: { [path]: sha(bytes) } };
  }
  const technical = reviewGate("Technical", technicalResult === "FAIL" ? "CHANGES_REQUIRED" : "IN_REVIEW",
    technicalResult);
  const art = acceptAsIs
    ? reviewGate("Artistic", "CHANGES_REQUIRED", "FAIL")
    : reviewGate("Artistic", "AWAITING_WEB");
  const owner = acceptAsIs ? documented({
    ...shared, type: "OWNER_ACCEPTED", eventId: "visual",
    status: { ...status, Artistic: "OWNER_ACCEPTED", Asset: {
      PASS: "AWAITING_WEB", PENDING: "IN_REVIEW", FAIL: "CHANGES_REQUIRED",
    }[technicalResult] },
  }) : undefined;
  if (owner) Object.assign(status, owner.status);
  const webAssetStatus = technicalResult === "FAIL" || webResult === "FAIL" ? "CHANGES_REQUIRED"
    : technicalResult === "PENDING" ? "IN_REVIEW"
    : webResult === "PENDING" ? "AWAITING_WEB" : "READY_FOR_APPROVAL";
  const web = reviewGate("Web", webAssetStatus, webResult);
  const decision = { ...shared, targetBuild: buildId, status: { ...web.status, Asset: "APPROVED" } };
  const approval = documented({ ...decision, type: "ASSET_APPROVAL", eventId: "approve", userApproval: true,
    reviews: { Technical: "Technical", Artistic: owner?.eventId ?? art.eventId, Web: "Web" } });
  const grant = documented({ ...decision, type: "DISTRIBUTION", eventId: "grant",
    approvalEventId: "approve", distributionAuthorized: true });
  const rows = [first, target, technical, art, ...(owner ? [owner] : []), web, approval, grant];
  const log = { ...d.events, events: rows };
  put(d.log, JSON.stringify(log));
  const publication = { ...decision, type: "PUBLICATION", eventId: "published",
    distributionEventId: grant.eventId, url: "https://assetlab.example/" };
  return { d, log, target, technical, art, owner, web, approval, grant, documented, decision, publication };
}

test("OWNER_ACCEPTED сохраняет Artistic FAIL и допускает упаковку после остальных проверок", () => {
  const { d, log, art, owner, target, approval, grant } = approved({ acceptAsIs: true });
  expect(journal.parse(log).events.find((e) => e.eventId === art.eventId)).toEqual(art);
  expect(d.run().assets[0]).toMatchObject({ attribution: d.a.attribution, description: d.a.description });
  const validate = (rows: unknown[]) => journal.safeParse({ ...log, events: rows }).success;
  expect(validate(log.events.filter((e) => e !== art))).toBe(true);
  expect(validate(log.events.filter((e) => e !== owner))).toBe(false);
  for (const [original, replacement] of [
    [owner, { ...owner, assetSha256: other }],
    [owner, { ...owner, glbSha256: other }],
    [art, { ...art, issues: [{ ...art.issues[0], priority: "P0" }] }],
    [approval, { ...approval, reviews: { ...approval.reviews, Artistic: art.eventId } }],
  ]) {
    expect(validate(log.events.map((e) => e === original ? replacement : e))).toBe(false);
  }
  for (const missing of ["Technical", "Web"]) {
    expect(validate(log.events.filter((e) => e.eventId !== missing))).toBe(false);
  }
  const pack = (name: string, events: unknown[]) => {
    put(d.log, JSON.stringify({ ...log, events }));
    return prepareCatalog(d.repo, join(d.repo, name), "public", buildId);
  };
  expect(() => pack("no-grant", log.events.filter((e) => e !== grant))).toThrow(/Нет разрешения/);
  const changed = { ...target, eventId: "other-build", targetBuild: other, status: owner!.status };
  expect(validate([...log.events, changed])).toBe(true);
  expect(() => pack("new-build", [...log.events, changed])).toThrow(/Нет разрешения/);
  put(join(d.repo, "visual.json"), "{}");
  expect(() => pack("damaged", log.events)).toThrow(/Доказательство visual.json/);
});

test.each([
  ["Technical", "FAIL"],
  ["Technical", "PENDING"],
  ["Web", "FAIL"],
  ["Web", "PENDING"],
] as const)("OWNER_ACCEPTED сохраняется при %s %s, утверждение и упаковка блокируются", (gate, result) => {
  const { d, log, owner, approval, grant } = approved({
    acceptAsIs: true, ...(gate === "Technical" ? { technicalResult: result } : { webResult: result }),
  });
  const pending = { ...log, events: log.events.filter((event) => event !== approval && event !== grant) };
  const parsed = journal.parse(pending);
  expect(parsed.events.find((event) => event.type === "OWNER_ACCEPTED")).toEqual(owner);
  expect(parsed.events.at(-1)?.status).toMatchObject({ [gate]: result, Artistic: "OWNER_ACCEPTED" });

  put(d.log, JSON.stringify(pending));
  expect(() => d.run()).toThrow(/Нет разрешения/);
  expect(() => journal.parse(log)).toThrow(/Нужны Technical и Web PASS/);
});

test("PUBLICATION дополняет историю и сохраняет публичный каталог для той же сборки", () => {
  const { d, log, approval, decision, publication, documented } = approved();
  expect(journal.parse(log).events).toEqual(log.events);
  const before = d.run();
  const record = documented(publication);
  const updated = { ...log, events: [...log.events, record] };
  put(d.log, JSON.stringify(updated));
  expect(journal.parse(updated).events).toEqual(updated.events);

  const out = join(d.repo, "after-publication");
  expect(prepareCatalog(d.repo, out, "public", buildId)).toEqual(before);
  expect(inventory(out)).toEqual(inventory(d.out));
  expect(() => prepareCatalog(d.repo, join(d.repo, "other-build"), "public", other)).toThrow(/Другая сборка/);

  const revoked = documented({ ...decision, type: "DISTRIBUTION", eventId: "revoked",
    approvalEventId: approval.eventId, distributionAuthorized: false });
  const afterRevocation = { ...updated, events: [...updated.events, revoked] };
  put(d.log, JSON.stringify(afterRevocation));
  expect(journal.parse(afterRevocation).events.at(-2)).toEqual(record);
  expect(() => prepareCatalog(d.repo, join(d.repo, "revoked"), "public", buildId)).toThrow(/Нет разрешения/);
});

test("PUBLICATION требует HTTPS и действующее разрешение для этой версии и сборки", () => {
  const { log, grant, target, art, publication } = approved();
  const record = { ...publication, evidence: grant.evidence };
  const validate = (events: unknown[]) => journal.safeParse({ ...log, events }).success;
  expect(validate([...log.events, record])).toBe(true);
  for (const variant of [
    { url: "http://assetlab.example/" },
    { url: "https:assetlab.example" },
    { url: "https://" },
    { assetVersion: "v003" },
    { targetBuild: other },
    { distributionEventId: grant.approvalEventId },
  ]) expect(validate([...log.events, { ...record, ...variant }]), JSON.stringify(variant)).toBe(false);
  expect(validate([...log.events.slice(0, -1), record])).toBe(false);
  expect(validate([...log.events, { ...grant, eventId: "revoked", distributionAuthorized: false }, record])).toBe(false);
  expect(validate([...log.events, { ...grant, eventId: "replaced" }, record])).toBe(false);
  expect(validate([...log.events, { ...target, eventId: "changed", targetBuild: other, status: art.status },
    record])).toBe(false);
});

test("публичный каталог отклоняет подмену URL в PUBLICATION", () => {
  const { d, log, publication, documented } = approved();
  const record = documented(publication);
  put(d.log, JSON.stringify({ ...log, events: [...log.events, { ...record, url: "https://other.example/" }] }));
  expect(() => d.run()).toThrow(/Содержание решения/);
});

test("новые критерии сбрасывают только Web и требуют отдельного решения", () => {
  const { d, log, grant, web, publication, documented } = approved();
  const contents = "Автоматизированная проверка Web";
  put(join(d.repo, webCriteriaPath), contents);
  d.git("add", webCriteriaPath);
  const criteriaCommit = d.snapshot();
  const bundle = inspectBundle(d.root);
  const verify = () => bindings(d.repo, d.log, bundle.a, bundle.files);
  expect(verify).toThrow(/действующих критериев Web/);
  const published = documented(publication);
  put(d.log, JSON.stringify({ ...log, events: [...log.events, published] }));
  expect(verify).toThrow(/действующих критериев Web/);
  const legacy = { ...web, eventId: "legacy", round: "R02", reviewCommit: criteriaCommit,
    reportUrl: web.reportUrl.replace(web.reviewCommit, criteriaCommit),
    evidence: Object.fromEntries(Object.keys(web.evidence).map(path => [path, other])) };
  put(d.log, JSON.stringify({ ...log, events: [...log.events, legacy] }));
  expect(verify).toThrow(/Заключение Web требует действующих критериев/);

  const decision = {
    type: "WEB_CRITERIA_UPDATE", eventId: "criteria", date: grant.date, author: grant.author,
    assetId: grant.assetId, assetVersion: grant.assetVersion, revision: grant.revision,
    assetSha256: grant.assetSha256, glbSha256: grant.glbSha256, submissionEventId: grant.submissionEventId,
    criteriaCommit, criteria: { ...grant.criteria, [webCriteriaPath]: sha(contents) },
    status: { Technical: "PASS", Artistic: "PASS", Web: "PENDING", Asset: "AWAITING_WEB" },
  };
  const proof = JSON.stringify(decision);
  put(join(d.repo, "criteria.json"), proof);
  const record = { ...decision, evidence: { "criteria.json": sha(proof) } };
  put(d.log, JSON.stringify({ ...log, events: [...log.events, record] }));
  expect(verify().latest).toEqual(decision.status);
  expect(verify().distributionBuild).toBeUndefined();
  expect(journal.safeParse({ ...log, events: [...log.events, {
    ...record, criteria: { ...record.criteria, "rules.md": other },
  }] }).success).toBe(false);
  expect(journal.safeParse({ ...log, events: [...log.events, record, {
    ...grant, eventId: "reuse-grant", criteria: record.criteria,
  }] }).success).toBe(false);
  put(join(d.repo, "criteria.json"), "{}");
  expect(verify).toThrow(/Доказательство criteria.json/);
});

describe("решения и доставка", () => {
  let sample: ReturnType<typeof approved>;
  beforeAll(() => { sample = approved(); });
  test("три PASS, утверждение, выпуск и точный состав", () => {
    const { d } = sample;
    const index = d.run();
    const item = index.assets[0];
    expect(index.buildId).toBe(buildId);
    expect(item).toEqual({
      ...d.row, title: "Tile", category: "tile", description: "test", attribution: "test", license: "test",
      triangles: 1, bytes: d.bytes.length, glbSha256: sha(d.bytes),
      previewSha256: d.a.files[d.a.paths.preview].sha256,
      glb: "/catalog/tile/v002/tile.glb", preview: "/catalog/tile/v002/tile.png",
    });
    expect(inventory(d.out)).toEqual({
      "index.json": sha(JSON.stringify(index) + "\n"),
      "tile/v002/tile.glb": sha(d.bytes), "tile/v002/tile.png": item.previewSha256,
    });
  });
  test.each(["build", "Technical", "Artistic", "Web", "approve"])("без события %s", (id) => {
    const { log } = sample;
    expect(journal.safeParse({ ...log, events: log.events.filter((e) => e.eventId !== id) }).success).toBe(false);
  });
  test("нет отдельного разрешения, отзыв, другая сборка и замена документа", () => {
    const { d, log, grant } = sample;
    const check = (name: string, target = buildId) =>
      prepareCatalog(d.repo, join(d.repo, name), "public", target);
    const original = readFileSync(d.log);
    try {
      expect(() => check("foreign", other)).toThrow(/Другая сборка/);
      put(d.log, JSON.stringify({ ...log, events: log.events.slice(0, -1) }));
      expect(() => check("missing")).toThrow(/Нет разрешения/);
      const revoked = { ...grant, eventId: "revoked", distributionAuthorized: false };
      const doc = JSON.stringify({ ...revoked, evidence: undefined });
      put(join(d.repo, "revoked.json"), doc);
      revoked.evidence = { "revoked.json": sha(doc) };
      put(d.log, JSON.stringify({ ...log, events: [...log.events, revoked] }));
      expect(() => check("revoked")).toThrow(/Нет разрешения/);
      put(d.log, JSON.stringify({ ...log, events: [...log.events, { ...revoked, distributionAuthorized: true }] }));
      expect(() => check("forged")).toThrow(/Содержание решения/);
    } finally { put(d.log, original); }
  });
  test("байты Web, критерии, последующий отказ и смена цели отменяют старые основания", () => {
    const { log, art, web, target, approval, grant } = sample;
    const fail = { ...web, round: "R02", result: "FAIL", eventId: "fail",
      evidence: { "docs/reviews/REVIEW-002-WEB.md": other },
      status: { ...web.status, Asset: "CHANGES_REQUIRED", Web: "FAIL" } };
    const changed = { ...target, eventId: "changed", targetBuild: other, status: art.status };
    for (const events of [
      [...log.events.slice(0, 4), { ...web, webLoadedSha256: other }],
      [...log.events.slice(0, 4), { ...web, criteria: { "rules.md": other } }],
      [...log.events, fail, { ...grant, eventId: "again" }],
      [...log.events, changed, { ...approval, eventId: "again" }],
      [...log.events.slice(0, -2), { ...approval, reviews: { ...approval.reviews, Web: "old" } }],
    ]) expect(journal.safeParse({ ...log, events }).success).toBe(false);
    expect(journal.parse({ ...log, events: [...log.events, changed] }).events.at(-1)?.status.Web).toBe("PENDING");
    expect(journal.parse({ ...log, events: [...log.events, fail] }).events.at(-1)?.status.Web).toBe("FAIL");
  });
});

test("CLI разделяет режимы и снимает прежний результат при ошибке R06", () => {
  const { repo, row, list } = setup(false);
  const root = join(repo, "apps/web/out");
  put(join(root, "index.html"), "home");
  put(join(root, "404.html"), "missing");
  const id = appId(root);
  put(join(repo, "work/web/app.json"), JSON.stringify(id));
  const run = (mode: string) => spawnSync(process.execPath, [resolve("tools/web/build.ts"), mode],
    { cwd: repo, encoding: "utf8" });
  const receipt = (mode: string) => JSON.parse(readFileSync(join(repo, "work/web", mode + ".json"), "utf8"));
  const content = join(repo, "tools/web/content.json");
  const text = {
    assets: [{ ...row, ru: { title: "Плитка", description: "Тест" }, en: { title: "Tile", description: "Test" } }],
    categories: [{ key: "tile", ru: "Плитки", en: "Tiles" }],
  };
  put(content, JSON.stringify({ ...text, assets: [] }));
  expect(run("local").status).toBe(1);
  expect(receipt("local")).toBeNull();
  put(content, JSON.stringify(text));
  expect(run("local").status).toBe(0);
  const translations = (mode: string) => JSON.parse(readFileSync(
    join(repo, receipt(mode).dir, "catalog/translations.json"), "utf8"));
  expect(translations("local")).toEqual({ buildId: id, ...text });
  expect(receipt("local").buildId).toBe(id);
  put(list, "[]");
  expect(run("public").status).toBe(0);
  expect(receipt("public").buildId).toBe(id);
  expect(Object.keys(receipt("public").files)).toEqual(["index.json", "translations.json"]);
  expect(translations("public")).toEqual({ buildId: id, assets: [], categories: [] });
  put(list, JSON.stringify([row, row]));
  const bad = run("public");
  expect(bad.status).toBe(1);
  expect(bad.stderr).toContain("Повтор версии");
  expect(receipt("public")).toBeNull();
  expect(receipt("local").buildId).toBe(id);
  put(join(root, "index.html"), "changed");
  expect(run("local").status).toBe(1);
  expect(receipt("local")).toBeNull();
});
