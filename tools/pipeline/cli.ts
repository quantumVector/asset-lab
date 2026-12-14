import assert from "node:assert/strict";
import { cpSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { parseArgs } from "node:util";
import { analyze } from "../../packages/asset-pipeline/analyze.ts";
import {
  bindings,
  hash,
  inspectBundle,
  inventory,
  json,
  regular,
  sameFiles,
  verifyMetrics,
} from "../../packages/asset-pipeline/bundle.ts";
import { framePlan, frames, pair } from "../../packages/asset-pipeline/frames.ts";
import { compareRecipe, compareVariants } from "../../packages/asset-pipeline/variants.ts";
import { sha256, blenderReport } from "../../packages/asset-schema/index.ts";
import { command, execute, runDirectory, save, type Step } from "./report.ts";

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      scene: { type: "string" },
      trust: { type: "string" },
      reference: { type: "string" },
      frames: { type: "string" },
      reuse: { type: "string" },
    },
  });
  const [mode, input] = positionals;
  assert(
    positionals.length === 2 && ["analyze", "run"].includes(mode),
    "analyze GLB [--scene N] | run BUNDLE --trust SHA [--reference DIR --frames PLAN [--reuse RUN]]",
  );
  if (mode === "analyze") {
    assert(
      Object.keys(values).every((k) => k === "scene") &&
        (values.scene === undefined || /^\d+$/.test(values.scene)),
    );
    return execute(runDirectory(), [
      {
        id: "glb",
        run: () =>
          analyze(readFileSync(input), values.scene === undefined ? undefined : Number(values.scene)),
      },
    ]);
  }
  const trust = sha256.parse(values.trust);
  assert(values.scene === undefined, "Для комплекта сцену задаёт рецепт");
  const external = values.reference !== undefined;
  if (external) assert(values.reference && values.reuse !== "", "Пустой путь");
  assert(external === !!values.frames && (!values.reuse || external), "Требуются опись и каталог эталонов");
  const plan = external
    ? framePlan.parse(
        Object.fromEntries(
          values.frames!.split(",").map((entry) => {
            const [name, n, ...extra] = entry.split("=");
            assert(!extra.length && /^\d+$/.test(n), "Группа=число");
            return [name, Number(n)];
          }),
        ),
      )
    : {};
  if (values.frames) assert.equal(Object.keys(plan).length, values.frames.split(",").length, "Повтор группы");
  const run = runDirectory(),
    bundle = join(run, "bundle");
  const ledger = "catalog/acceptance.json";
  const replay = values.reuse ?? run;
  const root = join(replay, "reproduction");
  const adapter = resolve("tools/pipeline/replay.py");
  let before: Record<string, string>, ledgerHash: string;
  let info: ReturnType<typeof inspectBundle>;
  let bound: ReturnType<typeof bindings>;
  const steps: Step[] = [];
  function add(id: string, fn: () => unknown) {
    steps.push({ id, run: fn });
  }
  add("snapshot", () => {
    assert(relative(realpathSync(input), realpathSync(run)).startsWith("../"), "Запуск внутри входа");
    ledgerHash = hash(regular(".", ledger));
    before = inventory(input, true);
    assert.equal(before["asset.json"], trust, "Недоверенный манифест");
    const { a } = inspectBundle(input);
    assert.equal(realpathSync(input), resolve("catalog", a.id, a.version), "Нужна зарегистрированная версия");
    cpSync(input, bundle, { recursive: true, errorOnExist: true, force: false });
    return { files: before, ledgerHash };
  });
  add("bundle", () => {
    info = inspectBundle(bundle, false);
    sameFiles(info.files, before);
    assert(!info.r.manual_steps.length, "Ручные операции требуют отдельного подтверждения");
    if (!external)
      assert(!info.r.source_sha256["rebuild.py"], "Для rebuild.py обязательны --reference и --frames");
    return { manifest: info.a, recipe: info.r, metrics: info.m };
  });
  add("journal", () => {
    bound = bindings(".", ledger, info.a, before);
    return bound;
  });
  add("glb", () => verifyMetrics(readFileSync(join(bundle, info.a.paths.glb)), info.m));

  function blender(id: string) {
    const app = process.env.BLENDER;
    assert(app && isAbsolute(app), "Задайте абсолютный путь BLENDER");
    const dest = resolve(run, id);
    command(
      run,
      id,
      app,
      [
        "-b",
        "--factory-startup",
        "--disable-autoexec",
        "--python-exit-code",
        "1",
        "-P",
        resolve("tools/blender/asset.py"),
        "--",
        id,
        resolve(bundle),
        dest,
      ],
      resolve(run),
    );
    const report = blenderReport.parse(json(regular(dest, "stats.json")));
    if (id === "export" || id === "join") assert(report.glb, "Нет экспорта");
    else assert(report.views, "Нет условий съёмки");
    assert.equal(report.blender + " " + report.build, info.r.tools.blender, "Версия Blender");
    return report;
  }
  let source: ReturnType<typeof blender>;
  add("export", () => {
    source = blender("export");
    assert.equal(source.input, info.m.source.sha256);
    assert.equal(source.stats.vertices, info.m.source.vertices);
    assert.equal(source.stats.triangles, info.m.source.counts[3]);
    assert.equal(source.glb, info.r.expected_glb_sha256.baseline);
    assert.equal(source.glb, hash(join(run, "export/model.glb")));
    return source;
  });
  if (external) {
    add("reproduce", () => {
      if (!values.reuse) {
        command(run, "driver", "python3.12", ["-B", adapter, "bundle", trust], resolve(run));
      } else {
        const path = relative(realpathSync("work/pipeline"), realpathSync(replay));
        assert(path && !path.startsWith("..") && !path.includes("/"), "Требуется отдельный локальный запуск");
      }
      const receipt = json(regular(replay, "replay.json"));
      assert(
        Number.isFinite(receipt.started) && Number.isFinite(receipt.ended) && receipt.started < receipt.ended,
      );
      regular(replay, "replay.out");
      regular(replay, "replay.err");
      assert.equal(receipt.exit, 0);
      assert.equal(receipt.adapter, hash(adapter));
      assert.equal(receipt.blender, process.env.BLENDER);
      assert.deepEqual(receipt.command.slice(1), ["-B", "rebuild.py", realpathSync(root), "--full"]);
      sameFiles(receipt.inputs, before);
      sameFiles(inventory(join(replay, "bundle")), before);
      sameFiles(inventory(root), receipt.outputs);
      return {
        replay,
        reused: !!values.reuse,
        receipt: join(replay, "replay.json"),
        seconds: receipt.ended - receipt.started,
        outputs: Object.keys(receipt.outputs).length,
      };
    });
    add("optimization", () => compareVariants(root, info.r, info.m));
    add("recipe", () => {
      assert.notEqual(realpathSync(values.reference!), realpathSync(root));
      const original = json(regular(values.reference!, "checks/master.json"));
      assert.deepEqual(source.stats, original.stats);
      return compareRecipe(values.reference!, root, bundle, info.r, bound.evidence);
    });
  } else {
    add("reproduce", () => {
      assert.deepEqual(
        Object.keys(info.r.expected_glb_sha256).sort(),
        ["baseline", "final"],
        "Для вариантов требуется полный адаптер",
      );
      const result = blender("join");
      assert.equal(result.glb, info.m.sha256);
      assert.equal(hash(join(run, "join/model.glb")), result.glb);
      return result;
    });
    add("optimization", () => {
      const base = analyze(readFileSync(join(run, "export/model.glb")), info.r.glTF_scene);
      const final = verifyMetrics(readFileSync(join(run, "join/model.glb")), info.m);
      assert.equal(base.scene_triangles, final.scene_triangles);
      assert.equal(base.scene_materials, final.scene_materials);
      assert(base.bytes >= final.bytes && base.mesh_primitives >= final.mesh_primitives);
      return { base, final, saved: base.bytes - final.bytes };
    });
  }
  let imported: ReturnType<typeof blender>;
  add("import", () => {
    imported = blender("import");
    assert.equal(imported.input, info.m.sha256);
    assert.deepEqual(imported.stats, info.m.roundtrip.stats);
    assert.deepEqual(imported.coverage, source.coverage, "Покрытие UV, нормалей и материалов");
    assert.deepEqual(imported.stats.materials, source.stats.materials);
    assert(
      imported.stats.bounds.every((v, i) =>
        v.every((x, j) => Math.abs(x - source.stats.bounds[i][j]) <= 1e-6),
      ),
      "Границы модели изменились более чем на 1 мкм",
    );
    assert.deepEqual(imported.stats.pivot_m, info.a.pivot.origin);
    return imported;
  });
  add("controls", () => {
    const baseline = blender("baseline");
    assert.deepEqual(baseline.views, imported.views);
    assert.deepEqual(baseline.coverage, imported.coverage);
    const rows = ["front", "back"].map((view) =>
      pair(
        join(run, "baseline", view + ".png"),
        join(run, "import", view + ".png"),
        join(run, "diff", "control-" + view + ".png"),
      ),
    );
    save(join(run, "control-pairs.json"), rows);
    assert(
      rows.every((row) => row.max <= 1),
      "Отклонение контрольного вида больше единицы RGBA8",
    );
    return { baseline, rows };
  });
  if (external) {
    add("frames", () => {
      const result = frames(values.reference!, root, plan, run);
      save(join(run, "pairs.json"), result);
      assert.equal(result.pixels, result.expected, "Декодированные пиксели");
      return {
        plan,
        pairs: result.pairs,
        bytes: result.bytes,
        pixels: result.pixels,
        detail: join(run, "pairs.json"),
      };
    });
  } else {
    add("frames", () => {
      const copy = blender("candidate");
      assert.deepEqual(copy.views, imported.views);
      const rows = ["front", "back"].map((view) =>
        pair(
          join(run, "candidate", view + ".png"),
          join(run, "import", view + ".png"),
          join(run, "diff", view + ".png"),
        ),
      );
      save(join(run, "pairs.json"), rows);
      assert(
        rows.every((row) => row.pixelEqual),
        "Декодированные пиксели",
      );
      return rows;
    });
  }
  steps.push({
    id: "unchanged",
    always: true,
    run: () => {
      assert(before && ledgerHash, "Нет исходной описи");
      const after = inventory(input, true);
      sameFiles(after, before);
      assert.equal(hash(ledger), ledgerHash);
      if (info) sameFiles(inventory(bundle), before);
      return { files: after, ledgerHash };
    },
  });
  return execute(run, steps);
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(JSON.stringify({ exit: 2, error: String(e).slice(0, 400) }));
  process.exitCode = 2;
}
