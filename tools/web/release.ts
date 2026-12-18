import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareCatalog, type Mode } from "@assetlab/asset-pipeline/catalog";
import { inventory, sameFiles } from "../../packages/asset-pipeline/bundle.ts";

import { translate } from "./translations.ts";
import { checkLabels, labels } from "../../apps/web/app/viewer/labels.ts";

export const shell = "apps/web/out";
const base = "work/web";

export function appId(root: string) {
  const files = inventory(root, true);
  assert(files["index.html"] && files["404.html"], "Неполная сборка");
  for (const file of Object.keys(files)) {
    assert(/^(?:(?:index|404|_not-found|_global-error)\.html|(?:index|_not-found|(?:_not-found\/)?__next\.[\w.-]+)\.txt|_next\/static\/.+\.(?:css|js|woff2))$/.test(file),
      "Посторонний файл " + file);
  }
  return createHash("sha256").update(JSON.stringify(Object.entries(files).sort())).digest("hex");
}

function save(name: string, data: unknown) {
  mkdirSync(base, { recursive: true });
  assert(lstatSync("work").isDirectory() && lstatSync(base).isDirectory());
  const path = join(base, name + ".json");
  const tmp = path + "." + process.pid;
  writeFileSync(tmp, JSON.stringify(data) + "\n", { flag: "wx" });
  renameSync(tmp, path);
}
export function register(buildId: string | null) {
  save("app", buildId);
}
export function current() {
  const buildId = appId(shell);
  assert.equal(buildId, JSON.parse(readFileSync(join(base, "app.json"), "utf8")), "Повторите pnpm build");
  return buildId;
}
export function pack(mode: Mode) {
  save(mode, null);
  const buildId = current();
  const dir = mkdtempSync(join(base, mode + "-"));
  const root = join(dir, "catalog");
  checkLabels(labels);
  const index = prepareCatalog(".", root, mode, buildId);
  const { assets } = index;
  writeFileSync(join(root, "translations.json"), JSON.stringify(translate(index)) + "\n", { flag: "wx" });
  save(mode, { dir, buildId, files: inventory(root) });
  console.log(JSON.stringify({ mode, buildId, dir, assets: assets.length }));
}

export function delivery(mode: Mode) {
  const receipt = JSON.parse(readFileSync(join(base, mode + ".json"), "utf8"));
  assert(receipt && new RegExp("^work/web/" + mode + "-[a-zA-Z0-9]{6}$").test(receipt.dir), "Нет сборки");
  assert.equal(receipt.buildId, current(), "Набор собран для другого приложения");
  const root = join(receipt.dir, "catalog");
  sameFiles(inventory(root), receipt.files);
  return { root, files: Object.keys(receipt.files) };
}
