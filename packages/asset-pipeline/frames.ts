import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { PNG } from "pngjs";
import { z } from "zod";
import { id, relativePath, sha256 } from "../asset-schema/index.ts";
import { inventory, json, pinnedJson, regular, sameFiles } from "./bundle.ts";
import { pixels, sha } from "./images.ts";

export function pair(left: string, right: string, difference: string) {
  const a = readFileSync(left),
    b = readFileSync(right);
  const x = pixels(a, left),
    y = pixels(b, right);
  const { width, height } = x;
  assert(width === y.width && height === y.height, "Несовместимые разрешения " + left);
  let changed = 0,
    max = 0,
    sum = 0,
    squares = 0;
  if (!x.data.equals(y.data)) {
    const diff = new PNG({ width, height });
    for (let i = 0; i < x.data.length; i += 4) {
      let peak = 0;
      for (let c = 0; c < 4; c++) {
        const d = Math.abs(x.data[i + c] - y.data[i + c]);
        peak = Math.max(peak, d);
        sum += d;
        squares += d * d;
      }
      if (peak) changed++;
      max = Math.max(max, peak);
      diff.data.set([peak, peak, peak, 255], i);
    }
    mkdirSync(dirname(difference), { recursive: true });
    writeFileSync(difference, PNG.sync.write(diff), { flag: "wx" });
  }
  return {
    left,
    right,
    width,
    height,
    sha256: [sha(a), sha(b)],
    byteEqual: a.equals(b),
    pixelEqual: !changed,
    changed,
    max,
    mean: sum / x.data.length,
    rms: Math.sqrt(squares / x.data.length),
    difference: changed ? difference : null,
  };
}

const size = z.tuple([z.int().positive(), z.int().positive()]);
const difference = z.looseObject({
  size, changed: z.int().nonnegative(), max: z.number(), rms: z.number(),
  mean_abs: z.number(), above_8: z.int().nonnegative(), p99: z.number(),
});
const probe = z.strictObject({ xy: z.tuple([z.number(), z.number()]), peak: z.number(), mean: z.number() });
const frameList = z.strictObject({
  files: z.record(relativePath, sha256),
  light: z.record(relativePath, z.strictObject({ button: probe, roller: probe })),
  support: z.record(relativePath, z.looseObject({
    k: z.number().positive(), groups: z.array(z.unknown()), feet: z.array(z.unknown()),
  })),
  source_differences: z.record(relativePath, difference),
  baseline_differences: z.record(relativePath, difference),
}).refine((x) =>
  Object.keys(x.source_differences).length > 0 &&
  [x.source_differences, x.baseline_differences, x.support].every((rows) =>
    Object.keys(rows).every((key) => Object.hasOwn(x.files, key))),
  "Нет измерений или неизвестный кадр",
);

const reviewedPair = z.object({
  left: z.string(), right: z.string(), sha256: z.tuple([sha256, sha256]),
  width: z.int().positive(), height: z.int().positive(), pixelEqual: z.literal(true),
});

// В pairs.json закреплены исходные PNG, в replay.json того же ревью — условия и полный состав.
// Повторный PNG может отличаться от исходного по байтам при совпадении пикселей.
export function frameProof(
  dir: string, replayHash: string, pairsHash: string, inputs: Record<string, string>, plan: Record<string, number>,
) {
  const proof = pinnedJson(regular(dir, "replay.json"), replayHash);
  assert.equal(proof.exit, 0);
  sameFiles(proof.inputs, inputs);
  const outputs = z.record(relativePath, sha256).parse(proof.outputs);
  const rows = z.array(reviewedPair).parse(pinnedJson(regular(dir, "pairs.json"), pairsHash).rows);
  const pairs = new Map<string, z.infer<typeof reviewedPair>>();
  for (const row of rows) {
    const key = row.left.slice(row.left.lastIndexOf("/renders/") + 1);
    assert(/^renders\/[^/]+\/[^/]+\.png$/.test(key) && row.right.endsWith("/" + key), row.left);
    assert(!pairs.has(key), "Повтор ракурса " + key);
    assert.equal(row.sha256[1], outputs[key], "Кадр ревью " + key);
    pairs.set(key, row);
  }
  const groups = Object.keys(framePlan.parse(plan)).sort();
  const lists = Object.keys(outputs).filter((name) => /^checks\/[^/]+-frames\.json$/.test(name));
  assert.deepEqual(lists.sort(), groups.map((g) => "checks/" + g + "-frames.json").sort(), "Группы ревью");
  assert.deepEqual([...pairs.keys()].sort(), Object.keys(outputs).filter((k) => k.startsWith("renders/")).sort());
  const expected = new Map<string, z.infer<typeof frameList>>();
  for (const group of groups) {
    const path = "checks/" + group + "-frames.json";
    const list = frameList.parse(pinnedJson(regular(dir, "reproduction/" + path), outputs[path]));
    assert.equal(Object.keys(list.files).length, plan[group], path);
    for (const [name, digest] of Object.entries(list.files)) {
      const key = "renders/" + group + "/" + name;
      assert.equal(digest, pairs.get(key)?.sha256[1], key);
    }
    expected.set(group, list);
  }
  assert.equal(pairs.size, Object.values(plan).reduce((sum, n) => sum + n, 0));
  return { pairs, expected, outputs };
}

export const framePlan = z.record(id, z.int().positive()).refine((x) => Object.keys(x).length > 0);
export function frames(
  reference: string, replay: string, plan: Record<string, number>, output: string,
  proof: ReturnType<typeof frameProof>,
) {
  assert.notEqual(resolve(reference), resolve(replay));
  const groups = Object.keys(framePlan.parse(plan)).sort();
  assert.deepEqual(groups, [...proof.expected.keys()], "План ревью");
  for (const root of [reference, replay]) {
    const lists = readdirSync(join(root, "checks")).filter((f) => f.endsWith("-frames.json"));
    assert.deepEqual(lists.sort(), groups.map((g) => g + "-frames.json").sort(), "Описи рендеров");
    assert.deepEqual(readdirSync(join(root, "renders")).sort(), groups, "Группы рендеров");
  }
  const rows = [];
  for (const group of groups) {
    const lists = [reference, replay].map((root) => {
      const list = frameList.parse(json(regular(root, "checks/" + group + "-frames.json")));
      assert.equal(Object.keys(list.files).length, plan[group], "Число кадров " + group);
      sameFiles(inventory(join(root, "renders", group)), list.files);
      return list;
    });
    const [{ files: before, ...conditions }, { files: after, ...actual }] = lists;
    const { files: reviewed, ...required } = proof.expected.get(group)!;
    assert.deepEqual(conditions, required, "Условия эталона " + group);
    const names = Object.keys(before).sort();
    assert.deepEqual(names, Object.keys(reviewed).sort(), "Ракурсы " + group);
    assert.deepEqual(Object.keys(after).sort(), names, "Пары " + group);
    for (const name of names) {
      const file = "renders/" + group + "/" + name;
      const verified = proof.pairs.get(file)!;
      assert.equal(before[name], verified.sha256[0], "Подмена эталона " + file);
      const row = pair(regular(reference, file), regular(replay, file), join(output, "diff", group, name));
      assert.deepEqual(row.sha256, [before[name], after[name]], file);
      assert.deepEqual([row.width, row.height], [verified.width, verified.height], file);
      rows.push(row);
    }
    assert.deepEqual(actual, conditions, "Свет, опора и сравнение " + group);
  }
  return {
    expected: Object.values(plan).reduce((a, b) => a + b, 0),
    pairs: rows.length,
    bytes: rows.filter((r) => r.byteEqual).length,
    pixels: rows.filter((r) => r.pixelEqual).length,
    rows,
  };
}
