import { assetKey, checkTranslations, content, type CatalogIndex } from "../../packages/asset-schema/catalog.ts";
import { json, regular } from "../../packages/asset-pipeline/bundle.ts";

export function translate(index: CatalogIndex) {
  const { assets, categories } = content.parse(json(regular(".", "tools/web/content.json")));
  const allowed = new Set(index.assets.map(assetKey));
  const keys = new Set(index.assets.map(row => row.category));
  return checkTranslations(index, {
    buildId: index.buildId,
    assets: assets.filter(row => allowed.has(assetKey(row))),
    categories: categories.filter(row => keys.has(row.key)),
  });
}
