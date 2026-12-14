import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { PNG } from "pngjs";
import { z } from "zod";
import { id, relativePath, sha256 } from "../asset-schema/index.ts";
import { inventory, json, regular, sameFiles } from "./bundle.ts";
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

const frameList = z.looseObject({ files: z.record(relativePath, sha256) });
export const framePlan = z.record(id, z.int().positive()).refine((x) => Object.keys(x).length > 0);
export function frames(reference: string, replay: string, plan: Record<string, number>, output: string) {
  assert.notEqual(resolve(reference), resolve(replay));
  const groups = Object.keys(framePlan.parse(plan)).sort();
  for (const root of [reference, replay]) {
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
    const names = Object.keys(before).sort();
    assert.deepEqual(Object.keys(after).sort(), names, "Пары " + group);
    for (const name of names) {
      const file = "renders/" + group + "/" + name;
      rows.push(pair(regular(reference, file), regular(replay, file), join(output, "diff", group, name)));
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
