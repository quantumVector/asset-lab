import { z } from "zod";
import { id, version, sha256 } from "./identity.ts";

const reference = z.strictObject({ id, version, assetSha256: sha256 });
export const selection = z.array(reference).refine(
  (rows) => new Set(rows.map((r) => r.id + "/" + r.version)).size === rows.length,
  "Повтор версии в списке",
);

const label = z.string().trim().min(1);
const item = reference.extend({
  title: label,
  description: label,
  category: label,
  attribution: label,
  license: label.nullable(),
  triangles: z.int().nonnegative(),
  bytes: z.int().positive(),
  glbSha256: sha256,
  previewSha256: sha256,
  glb: label,
  preview: label,
}).refine((row) => {
  const base = `/catalog/${row.id}/${row.version}/${row.id}`;
  return row.glb === base + ".glb" && row.preview === base + ".png";
}, "Адреса доставки");

export const catalogIndex = z.strictObject({
  buildId: sha256,
  assets: z.array(item),
});
export type CatalogIndex = z.infer<typeof catalogIndex>;

const copy = z.strictObject({ title: label, description: label });
const productionModel = z.strictObject({
  name: label,
  reasoningEffort: z.enum(["none", "minimal", "low", "medium", "high", "xhigh"]),
  role: z.literal("version-preparation").optional(),
});
export type ProductionModel = z.infer<typeof productionModel>;

const translations = z.strictObject({
  buildId: sha256,
  assets: z.array(reference.extend({
    ru: copy,
    en: copy,
    productionModels: z.array(productionModel).min(1).optional(),
  })),
  categories: z.array(z.strictObject({ key: label, ru: label, en: label })),
});
export const content = translations.omit({ buildId: true }).refine(({ assets, categories }) =>
  new Set(assets.map(assetKey)).size === assets.length &&
  new Set(categories.map(c => c.key)).size === categories.length, "Повтор перевода");
export type Translations = z.infer<typeof translations>;
export const assetKey = (row: Pick<CatalogIndex["assets"][number], "id" | "version">) =>
  row.id + "/" + row.version;

// Одна проверка при упаковке и при получении. Удаление из множества ловит и повторы.
export function checkTranslations(index: CatalogIndex, data: unknown) {
  const value = translations.parse(data);
  const assets = new Map(index.assets.map(row => [assetKey(row), row.assetSha256]));
  const categories = new Set(index.assets.map(row => row.category));
  if (value.buildId !== index.buildId || assets.size !== index.assets.length ||
      value.assets.some(row => assets.get(assetKey(row)) !== row.assetSha256 || !assets.delete(assetKey(row))) ||
      value.categories.some(row => !categories.delete(row.key)) || assets.size || categories.size) {
    throw new Error("translations");
  }
  return value;
}
