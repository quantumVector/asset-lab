import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { catalogIndex, selection, type CatalogIndex } from "@assetlab/asset-schema/catalog";
import { bindings, inspectBundle, json, regular, verifyMetrics } from "./bundle.ts";
import { sha } from "./images.ts";

export type Mode = "local" | "public";

// Выход всегда новый. Вызывающая сторона публикует каталог целиком только после успеха.
export function prepareCatalog(repo: string, output: string, mode: Mode, buildId: string) {
  assert(mode === "local" || mode === "public");
  const list = mode === "public" ? "catalog/public.json" : "work/candidates.json";
  const rows = selection.parse(json(regular(repo, list)));
  mkdirSync(output);
  const assets: CatalogIndex["assets"] = [];
  for (const { id, version, assetSha256 } of rows) {
    const key = id + "/" + version;
    regular(repo, "catalog/" + key + "/asset.json");
    const root = join(repo, "catalog", key);
    const { a, files, m } = inspectBundle(root);
    assert.equal(files["asset.json"], assetSha256, "SHA-256 asset.json");
    const { distributionBuild } = bindings(repo, regular(repo, "catalog/acceptance.json"), a, files);
    if (mode === "public") {
      assert(a.license && a.rights.distribution, "Нет прав распространения");
      assert(distributionBuild, "Нет разрешения выпуска");
      assert.equal(distributionBuild, buildId, "Другая сборка приложения");
    }
    const read = (name: string) => {
      const bytes = readFileSync(regular(root, name));
      assert.equal(sha(bytes), files[name], "Подмена " + name);
      return bytes;
    };
    const glb = read(a.paths.glb);
    verifyMetrics(glb, m);
    const dir = join(output, key);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, id + ".glb"), glb);
    writeFileSync(join(dir, id + ".png"), read(a.paths.preview));
    const base = "/catalog/" + key + "/" + id;
    assets.push({
      id, version, assetSha256, title: a.title, description: a.description,
      category: a.category, attribution: a.attribution, license: a.license,
      triangles: m.scene_triangles, bytes: glb.length, glbSha256: m.sha256,
      previewSha256: files[a.paths.preview], glb: base + ".glb", preview: base + ".png",
    });
  }
  const index = catalogIndex.parse({ buildId, assets });
  writeFileSync(join(output, "index.json"), JSON.stringify(index) + "\n");
  return index;
}
