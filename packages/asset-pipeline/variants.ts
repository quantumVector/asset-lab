import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sceneStats, type Recipe, type Metrics } from "../asset-schema/index.ts";
import { analyze } from "./analyze.ts";
import { hash, json, regular, sameFiles, inventory } from "./bundle.ts";

export function compareVariants(root: string, r: Recipe, m: Metrics) {
  const sizes = [];
  for (const [name, expected] of Object.entries(r.expected_glb_sha256)) {
    const file = regular(root, name + ".glb");
    assert.equal(hash(file), expected, name);
    const a = analyze(readFileSync(file), r.glTF_scene);
    assert(
      a.primitives.every((p) => !p.degenerate && !p.repeated),
      name,
    );
    const imported = json(regular(root, "checks/" + name + "-import.json"));
    const stats = sceneStats.parse(imported.stats);
    assert.equal(imported.glb, expected, name);
    assert.equal(stats.triangles, a.scene_triangles, name);
    assert.equal(stats.materials.length, a.scene_materials, name);
    assert.deepEqual(imported.settings, r.reimport, name);
    assert.equal(stats.root, r.master.root, name);
    if (name !== "baseline") {
      const report = json(regular(root, "checks/" + name + "-checked.json"));
      const blend = hash(regular(root, name + ".blend"));
      assert.equal(report.glb, expected);
      for (const h of [
        report.blend,
        report.copyBefore,
        report.copyAfter,
        hash(regular(root, "checks/" + name + "-reopen.blend")),
      ])
        assert.equal(h, blend, "Повторное открытие " + name);
    }
    if (name === "final") {
      assert.deepEqual(imported, m.roundtrip);
      assert.deepEqual(json(regular(root, "checks/final-comparison.json")), m.surfaces);
      assert.deepEqual(json(regular(root, "checks/uv-final.json")), m.geometry);
    }
    sizes.push({
      name,
      sha256: a.sha256,
      bytes: a.bytes,
      geometry: a.geometry_bytes,
      png: a.png_bytes,
      meshes: a.unique_meshes,
      primitives: a.mesh_primitives,
      positions: a.positions,
      triangles: a.scene_triangles,
      dimensions: a.dimensions,
      materials: a.scene_materials,
    });
  }
  const baseline = sizes.find((x) => x.name === "baseline")!,
    final = sizes.find((x) => x.name === "final")!;
  assert.equal(final.triangles, baseline.triangles);
  assert.equal(final.materials, baseline.materials);
  assert(
    final.dimensions &&
      baseline.dimensions &&
      final.dimensions.every((v, i) => Math.abs(v - baseline.dimensions![i]) <= 1e-6),
    "Габариты изменились более чем на 1 мкм",
  );
  const saved = baseline.bytes - final.bytes;
  assert(saved >= 0 && final.primitives <= baseline.primitives, "Нет подтверждения оптимизации");
  return { sizes, saved, percent: (100 * saved) / baseline.bytes };
}

// Соглашения адаптера полного rebuild.py. Имена вариантов поставляет рецепт.
export function compareRecipe(
  reference: string,
  root: string,
  bundle: string,
  r: Recipe,
  evidence: Record<string, string>,
) {
  const checks = ["coordinates", "filter", "moving", "topology", "uv-final", "preview-rgb"];
  for (const label of Object.keys(r.expected_glb_sha256)) {
    for (const suffix of ["import", "comparison", "validation"]) checks.push(label + "-" + suffix);
    if (label !== "baseline") checks.push(label + "-fit");
  }
  for (const key of checks) {
    const path = "checks/" + key + ".json";
    assert.deepEqual(json(regular(root, path)), json(regular(reference, path)), key);
  }
  assert.deepEqual(json(regular(root, "checks/preview-rgb.json")), r.expected_preview);
  assert.deepEqual(json(regular(bundle, "source/cameras.json")), r.render.cameras);
  assert.deepEqual(json(regular(reference, "cameras.json")), r.render.cameras);
  const referenceRecipe = regular(reference, "export-recipe.json");
  assert(
    Object.entries(evidence).some(
      ([k, h]) => k.endsWith("/export-recipe.json") && h === hash(referenceRecipe),
    ),
    "Нет привязки рецепта в журнале",
  );
  assert.deepEqual(json(referenceRecipe).recipe, json(regular(bundle, "source/recipe.json")));
  const paint = inventory(join(root, "checks/paint"));
  sameFiles(paint, json(regular(root, "checks/paint.json")));
  for (const value of Object.values(paint))
    assert(Object.values(r.source_sha256).includes(value), "Исходная карта");
  const sheets = Object.entries(evidence).filter(([path]) => path.endsWith("-sheet.png"));
  assert(sheets.length, "Нет листов в описи");
  for (const [path, expected] of sheets)
    assert.equal(hash(regular(root, path.split("/").at(-1)!)), expected, path);
  return { checks, paint, sheets: sheets.map(([key]) => key), render: r.render };
}
