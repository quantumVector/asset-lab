import assert from "node:assert/strict";
import type { Review } from "../asset-schema/index.ts";

// Только эти два архивных документа предшествуют машиночитаемому формату.
// В обоих списках перечислены открытые замечания, включая рекомендации P3.
const historical = new Set([
  "826d74f4a62e5d5ee51d54f8560f9b78698db196ca2f667f2c5a978358cfbeaf",
  "b6681eed4a98555450a3f62a28049591449c2731d66d04d59a2e8ce98e04c8b4",
]);

export function verifyVerdict(e: Review, document: string, digest: string) {
  const headings = [...document.matchAll(/^\*\*(\w+) Quality Gate · (\w+)\*\* · (?:[^·\n]+ · )?(R\d+)\b/gm)];
  assert.equal(headings.length, 1, "Требуется одно заключение Quality Gate");
  assert.deepEqual(headings[0].slice(1), [e.gate, e.result, e.round], "Заголовок заключения");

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

  const blocks = [...document.matchAll(/^```assetlab-review\n([\s\S]*?)\n```$/gm)];
  assert.equal(blocks.length, 1, "Требуется один блок assetlab-review");
  assert.deepEqual(JSON.parse(blocks[0][1]), {
    submissionEventId, assetId, assetVersion, revision, assetSha256, glbSha256,
    reviewedCommit, criteria, gate, round, reviewer, result, issues,
    ...(gate === "Web" ? { targetBuild, webLoadedSha256 } : {}),
  }, "Содержание заключения расходится с событием");
}
