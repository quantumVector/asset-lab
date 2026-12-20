import { assetKey, type CatalogIndex, type Translations } from "@assetlab/asset-schema/catalog";
import type { Language } from "../viewer/labels.ts";

export type Order = "default" | "name" | "count";
export const pageSize = 40;
const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replaceAll("ё", "е").trim().replace(/\s+/gu, " ");

export function prepare(index: CatalogIndex, translations?: Translations) {
  const categories = new Map(translations?.categories.map(c => [c.key, c]));
  const names = new Map(translations?.assets.map(a => [assetKey(a), a]));
  const keys = [...new Set(index.assets.map(a => a.category))];
  const rows = index.assets.map(asset => {
    const key = assetKey(asset);
    const text = names.get(key);
    const category = categories.get(asset.category);
    const local = (lang: Language) => ({
      ...asset, ...text?.[lang], category: category?.[lang] ?? asset.category,
      productionModels: text?.productionModels,
    });
    const ru = local("ru"), en = local("en");
    const words = normalize([asset.id, asset.title, asset.description, asset.category,
      ru.title, ru.description, ru.category, en.title, en.description, en.category].join(" "));
    return { key, category: asset.category, ru, en, words };
  });
  function duplicates(lang: Language) {
    const seen = new Set<string>(), repeated = new Set<string>();
    for (const row of rows) {
      const title = row[lang].title;
      if (seen.has(title)) repeated.add(title);
      seen.add(title);
    }
    return repeated;
  }
  return {
    rows, keys, categories, repeated: { ru: duplicates("ru"), en: duplicates("en") },
    buildId: index.buildId, untranslated: !translations && rows.length > 0,
  };
}

export type Gallery = ReturnType<typeof prepare>;
export function results(data: Gallery, lang: Language, query: string, category: string, order: Order) {
  const terms = normalize(query).split(" ");
  const found = data.rows.filter(row => (!category || category === row.category) &&
    terms.every(term => row.words.includes(term)));
  if (order !== "default") {
    const collator = new Intl.Collator(lang, { numeric: true });
    found.sort((a, b) => (order === "count" ? a[lang].triangles - b[lang].triangles :
      collator.compare(a[lang].title, b[lang].title)) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
  return found.map(row => row[lang]);
}
