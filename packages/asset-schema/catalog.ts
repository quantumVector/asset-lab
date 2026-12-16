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
