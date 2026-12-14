import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { hash, inventory, json, pinnedJson, regular, sameFiles } from "../../packages/asset-pipeline/bundle.ts";

type Origin = { reused: false } | { reused: true; sha256: string };

export function verifyReceipt(
  replay: string, origin: Origin, python: string, blender: string, adapter: string,
  before: Record<string, string>, expectedOutputs: Record<string, string>,
) {
  const root = join(replay, "reproduction");
  const path = regular(replay, "replay.json");
  const receipt = origin.reused ? pinnedJson(path, origin.sha256) : json(path);
  assert(
    Number.isFinite(receipt.started) && Number.isFinite(receipt.ended) && receipt.started < receipt.ended,
  );
  regular(replay, "replay.out");
  regular(replay, "replay.err");
  assert.equal(receipt.exit, 0);
  assert.equal(receipt.adapter, hash(adapter));
  assert.equal(receipt.blender, blender);
  sameFiles(receipt.inputs, before);
  sameFiles(inventory(join(replay, "bundle")), before);
  assert.deepEqual(Object.keys(receipt.outputs).sort(), Object.keys(expectedOutputs).sort(), "Состав повтора");
  sameFiles(inventory(root), receipt.outputs);
  assert.deepEqual(receipt.command, [python, "-B", "rebuild.py", realpathSync(root), "--full"]);
  return {
    replay, reused: origin.reused, receipt: path, sha256: origin.reused ? origin.sha256 : hash(path),
    seconds: receipt.ended - receipt.started,
    outputs: Object.keys(receipt.outputs).length,
  };
}
