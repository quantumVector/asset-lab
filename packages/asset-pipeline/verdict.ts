import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { parseJson } from "./json.ts";
import type { Review } from "../asset-schema/index.ts";

// Только эти два архивных документа предшествуют машиночитаемому формату.
// В обоих списках перечислены открытые замечания, включая рекомендации P3.
const historical = new Set([
  "826d74f4a62e5d5ee51d54f8560f9b78698db196ca2f667f2c5a978358cfbeaf",
  "b6681eed4a98555450a3f62a28049591449c2731d66d04d59a2e8ce98e04c8b4",
]);

const block = /^```assetlab-review\n([\s\S]*?)\n```$/gm;

export function verifyVerdict(e: Review, document: string, digest: string) {
  // Сначала считаем и нестандартно оформленные объявления, затем проверяем формат.
  const headings = document.split(/\r?\n/).filter((line) => /Quality\s+Gate\s*·/i.test(line));
  assert.equal(headings.length, 1, "Требуется одно заключение Quality Gate");
  const heading = headings[0].trimStart().match(/^\*\*(\w+) Quality Gate · (\w+)\*\* · (?:[^·\n]+ · )?(R\d+)\b/);
  assert.deepEqual(heading?.slice(1), [e.gate, e.result, e.round], "Заголовок заключения");

  const { submissionEventId, assetId, assetVersion, revision, assetSha256, glbSha256,
    reviewedCommit, criteria, gate, round, reviewer, result, issues, targetBuild, webLoadedSha256 } = e;
  if (historical.has(digest)) {
    for (const value of [submissionEventId, assetId + "/" + assetVersion, reviewedCommit,
      assetSha256, glbSha256, ...Object.values(criteria)])
      assert(document.includes("`" + value + "`"), "Привязка архивного заключения " + value);
    assert(document.includes(", " + revision + ","), "Ревизия архивного заключения");
    const declared = [...document.matchAll(/^(?:\| |\*\*)(R[\w-]+) · (P[0-3]) · /gm)]
      .map(([, id, priority]) => ({ id, priority, status: "OPEN" }));
    assert.deepEqual(issues.map(({ id, priority, status }) => ({ id, priority, status })),
      declared, "Замечания архивного заключения");
    return;
  }

  const markers = document.match(/^[^\S\n]*(?:`{3,}|~{3,})[ \t]*assetlab-review\b/gmi);
  const blocks = [...document.matchAll(block)];
  assert(markers?.length === 1 && blocks.length === 1, "Требуется один блок assetlab-review");
  const decision = {
    submissionEventId, assetId, assetVersion, revision, assetSha256, glbSha256,
    reviewedCommit, criteria, gate, round, reviewer, result, issues,
    ...(gate === "Web" ? { targetBuild, webLoadedSha256 } : {}),
  };
  assert.deepEqual(parseJson(blocks[0][1]), decision, "Содержание заключения расходится с событием");
  return decision;
}

// Все родители на границе диапазона — прежний раунд и влитые ветки,
// не происходящие от него. В их истории решения ещё не должно быть.
export function verifyHistory(
  git: (...args: string[]) => Buffer, previous: string, current: string, path: string,
  decision: ReturnType<typeof verifyVerdict>,
) {
  assert.equal(git("rev-parse", "--is-shallow-repository").toString().trim(), "false", "Нужна полная история Git");
  const range = git("rev-list", "--boundary", "--ancestry-path", previous + ".." + current);
  const before = range.toString().split("\n").filter((line) => line.startsWith("-")).map((line) => line.slice(1));
  assert(before.includes(previous), "История заключения");
  const blob = git("rev-parse", current + ":" + path).toString().trim();
  const old = git("rev-list", "--objects", "--no-object-names", ...before).toString().split("\n");
  assert(!old.includes(blob), "Заключение уже существовало до предыдущей проверки");
  if (!decision) return;

  // Перенос, возврат удалённого файла и правки оформления не создают нового решения.
  const changes = git("log", "--full-history", "-m", "--root", "--format=", "--raw", "--no-abbrev",
    "--no-renames", ...before, "--", "docs/reviews/");
  const blobs = new Set<string>();
  for (const [, id] of changes.toString().matchAll(/^:\d+ 100\d+ \w+ (\w+) /gm)) blobs.add(id);
  for (const id of blobs) {
    const text = git("cat-file", "blob", id).toString();
    for (const [, json] of text.matchAll(block)) {
      let prior;
      try { prior = parseJson(json); } catch { continue; }
      assert(!isDeepStrictEqual(decision, prior), "Решение уже существовало до предыдущей проверки");
    }
  }
}
