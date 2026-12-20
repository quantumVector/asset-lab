import { expect, test } from "vitest";
import { checkTranslations, type CatalogIndex, type Translations } from "../../packages/asset-schema/catalog.ts";
import { prepare, results } from "../../apps/web/app/gallery/search.ts";
import { labels, checkLabels, quantity } from "../../apps/web/app/viewer/labels.ts";
import { translate } from "../../tools/web/translations.ts";

const hash = "b".repeat(64);
const index: CatalogIndex = { buildId: hash, assets: ["oak", "spruce", "oak"].map((id, i) => ({
  id, version: i === 0 ? "v002" : "v001", assetSha256: hash, glbSha256: hash, previewSha256: hash,
  title: id, category: i === 1 ? "tree" : "plant", description: "original", attribution: "Test",
  glb: "", preview: "", license: null, triangles: [10, 2, 10][i], bytes: 1,
})) };
const copy: Translations = {
  buildId: hash,
  categories: [{ key: "tree", ru: "Дерево", en: "Tree" }, { key: "plant", ru: "Растение", en: "Plant" }],
  assets: index.assets.map(({ id, version, assetSha256 }, i) => ({
    id, version, assetSha256, ru: { title: ["Дуб 10","Ёлка","Дуб 2"][i], description: "Зелёный" },
    en: { title: ["Oak 2","Spruce","Oak 10"][i], description: "Green" },
  })),
};
test("проверка полноты переводов и привязок, порядок записей произвольный", () => {
  expect(checkTranslations(index, copy)).toEqual(copy);
  expect(() => checkTranslations(index, { ...copy, assets: copy.assets.toReversed() })).not.toThrow();
  for (const change of [
    { buildId: "a".repeat(64) }, { assets: [] }, { assets: [...copy.assets, copy.assets[0]] },
    { categories: copy.categories.slice(1) }, { categories: [...copy.categories, copy.categories[0]] },
    { categories: [...copy.categories, { key: "other", ru: "Иное", en: "Other" }] },
    ...[{ version: "v003" }, { id: "bad" }, { assetSha256: "a".repeat(64) }, { ru: undefined },
      { en: { title: "Tree", description: "   " } }].map(patch => ({
      assets: [{ ...copy.assets[0], ...patch }, ...copy.assets.slice(1)],
    })),
  ]) expect(() => checkTranslations(index, { ...copy, ...change })).toThrow();
  expect(() => translate(index)).toThrow();
  expect(translate({ buildId: hash, assets: [] })).toEqual({ buildId: hash, assets: [], categories: [] });
  expect(() => checkLabels({ ...labels, en: { ...labels.en, sort: " " } })).toThrow();
  expect(() => checkLabels({ ...labels, ru: { ...labels.ru, extra: "?" } })).toThrow();
});

test("NFKC, ё, все слова, смешанный запрос, категории и сортировка с равенствами", () => {
  const data = prepare(index, copy);
  expect(results(data, "en", "  ЕЛКА  Ｇreen  ДЕРЕВО ", "tree", "default").map(a => a.title)).toEqual(["Spruce"]);
  expect(results(data, "ru", "spru  зеленый", "plant", "default")).toHaveLength(0);
  expect(results(data, "en", "oak", "", "default").map(a => a.version)).toEqual(["v002", "v001"]);
  expect(results(data, "ru", "", "plant", "name").map(a => a.title)).toEqual(["Дуб 2", "Дуб 10"]);
  expect(results(data, "en", "", "plant", "name").map(a => a.version)).toEqual(["v002", "v001"]);
  expect(results(data, "ru", "", "", "count").map(a => a.title)).toEqual(["Ёлка","Дуб 2","Дуб 10"]);
  expect(prepare(index).repeated.ru.has("oak")).toBe(true);
});

test("формы количества моделей", () => {
  expect([0,1,2,5,11,21,22].map(n => quantity(n,"ru","models"))).toEqual([
    "0 моделей","1 модель","2 модели","5 моделей","11 моделей","21 модель","22 модели",
  ]);
  expect([1,2,1024].map(n => quantity(n,"en","models"))).toEqual(["1 model","2 models","1,024 models"]);
});

test("модели связаны с версией и хешем манифеста", () => {
  const astra = { name: "GPT-6.3 Astra", reasoningEffort: "xhigh" };
  const sol = { name: "GPT-6.2 Sol", reasoningEffort: "medium", role: "version-preparation" };
  const assets = copy.assets.map(row => row.id === "oak" ? {
    ...row, productionModels: row.version === "v002" ? [astra, sol] : [astra],
  } : row);
  const checked = checkTranslations(index, { ...copy, assets });
  const data = prepare(index, checked);
  for (const lang of ["ru", "en"] as const) {
    expect(results(data, lang, "oak", "", "default").map(row => row.productionModels)).toEqual([[astra, sol], [astra]]);
    expect(results(data, lang, "spruce", "", "default")[0].productionModels).toBeUndefined();
  }
  for (const patch of [
    { assetSha256: "a".repeat(64) }, { productionModels: [] },
    { productionModels: [{ ...sol, reasoningEffort: "invalid" }] },
    { productionModels: [{ ...sol, role: "review" }] },
  ]) {
    expect(() => checkTranslations(index, { ...copy, assets: [{ ...assets[0], ...patch }, ...assets.slice(1)] })).toThrow();
  }
});
