import assert from "node:assert/strict";
import { isUtf8 } from "node:buffer";
import { isDeepStrictEqual } from "node:util";
import { parseJson } from "./json.ts";
import type { Review } from "../asset-schema/index.ts";

// Только эти два архивных документа предшествуют машиночитаемому формату.
// В обоих списках перечислены открытые замечания, включая рекомендации P3.
const historical = new Set([
  "826d74f4a62e5d5ee51d54f8560f9b78698db196ca2f667f2c5a978358cfbeaf",
  "b6681eed4a98555450a3f62a28049591449c2731d66d04d59a2e8ce98e04c8b4",
]);

// Сначала извлекаем все объявления из одних и тех же байтов. Проверять
// единственность нужно у события. В истории важен каждый прежний блок,
// даже если у черновика нет заголовка или рядом есть другое решение.
function readVerdict(bytes: Uint8Array) {
  const document = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
  const lines = document.split("\n");
  const declarations = document.match(/Quality\s+Gate\s*·/gi) ?? [];
  const heading = lines.find((line) => /Quality\s+Gate\s*·/i.test(line));
  // Считаем метки независимо от позиции, включая цитаты, списки и отступы.
  const markers = document.match(/(?:`{3,}|~{3,})[^\S\n]*assetlab-review\b/gi) ?? [];
  const blocks: ({ value: unknown } | { error: SyntaxError })[] = [];
  let start = 0;
  let fence = "";
  for (const [i, line] of lines.entries()) {
    const open = /^ {0,3}(`{3,}|~{3,})[ \t]*assetlab-review[ \t]*$/.exec(line);
    if (open) {
      start = i + 1;
      fence = open[1];
    } else if (fence && /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1].startsWith(fence)) {
      try {
        blocks.push({ value: parseJson(lines.slice(start, i).join("\n")) });
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        blocks.push({ error });
      }
      fence = "";
    }
  }
  return { document, heading, declarations, markers, blocks };
}

export function verifyVerdict(e: Review, bytes: Uint8Array, digest: string) {
  const { document, heading, declarations, markers, blocks } = readVerdict(bytes);
  assert.equal(declarations.length, 1, "Требуется одно заключение Quality Gate");
  const pattern = historical.has(digest)
    ? /^\*\*(\w+) Quality Gate · (\w+)\*\* · [^·\n]+ · (R\d+) · .+$/
    : /^ {0,3}\*\*(\w+)[ \t]+Quality[ \t]+Gate[ \t]*·[ \t]*(\w+)\*\*[ \t]*·[ \t]*(R\d+)[ \t]*$/;
  assert.deepEqual(heading?.match(pattern)?.slice(1), [e.gate, e.result, e.round], "Заголовок заключения");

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

  assert(markers.length === 1 && blocks.length === 1, "Требуется один блок assetlab-review");
  if ("error" in blocks[0]) throw blocks[0].error;
  const decision = {
    submissionEventId, assetId, assetVersion, revision, assetSha256, glbSha256,
    reviewedCommit, criteria, gate, round, reviewer, result, issues,
    ...(gate === "Web" ? { targetBuild, webLoadedSha256 } : {}),
  };
  assert.deepEqual(blocks[0].value, decision, "Содержание заключения расходится с событием");
  return decision;
}

// Текущий отчёт обязан в точности совпасть с журналом. Для поиска повтора
// перестановка замечаний с теми же ID тоже не создаёт нового решения.
function identity(value: unknown) {
  if (!value || typeof value !== "object" || !("issues" in value) || !Array.isArray(value.issues) ||
      !value.issues.every((issue) => typeof issue?.id === "string")) return value;
  return { ...value, issues: value.issues.toSorted((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0) };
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
  const expected = identity(decision);
  for (const id of blobs) {
    const bytes = git("cat-file", "blob", id);
    // В истории ищем блоки в любом текстовом файле, независимо от имени.
    // Байты вложения могут содержать даже саму метку. Отчёт события
    // всегда проходит строгий readVerdict в verifyVerdict без этого фильтра.
    if (!bytes.includes("assetlab-review") || !isUtf8(bytes)) continue;
    const { blocks } = readVerdict(bytes);
    for (const block of blocks) {
      if ("value" in block)
        assert(!isDeepStrictEqual(expected, identity(block.value)), "Решение уже существовало до предыдущей проверки");
    }
  }
}
