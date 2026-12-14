import { execFileSync } from "node:child_process";
import { verifyReceipt } from "./receipt.ts";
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
import { framePlan, frameProof, frames, pair } from "../../packages/asset-pipeline/frames.ts";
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
      proof: { type: "string" },
      "proof-replay": { type: "string" },
      "proof-pairs": { type: "string" },
      reuse: { type: "string" },
      "reuse-sha256": { type: "string" },
    },
  });
  const [mode, input] = positionals;
  assert(
    positionals.length === 2 && ["analyze", "run"].includes(mode),
    "analyze GLB [--scene N] | run BUNDLE --trust SHA [--reference DIR --frames PLAN --proof DIR --proof-replay SHA --proof-pairs SHA [--reuse RUN --reuse-sha256 SHA]]",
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
  assert(values.reuse !== "" && values.reference !== "", "Пустой путь");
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
  const proofDir = values.proof;
  assert(external ? proofDir : [proofDir, values["proof-replay"], values["proof-pairs"]]
    .every((v) => v === undefined), "Для эталонов нужен независимый прогон --proof");
  const origin = values.reuse !== undefined
    ? { reused: true as const, sha256: sha256.parse(values["reuse-sha256"]) }
    : { reused: false as const };
  if (!origin.reused) assert(values["reuse-sha256"] === undefined, "Хеш без --reuse");
  let proof: ReturnType<typeof frameProof>;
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
    if (external) {
      proof = frameProof(
        proofDir!, sha256.parse(values["proof-replay"]), sha256.parse(values["proof-pairs"]), before, plan,
      );
    }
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
    assert.equal(report.stats.root, info.r.master.root);
    if (id === "export" || id === "join") {
      assert(report.glb, "Нет экспорта");
      assert.equal(report.stats.scene, info.r.master.scene);
      assert.deepEqual(report.stats.collection, [info.r.master.collection]);
      assert.deepEqual(report.stats.objects, [...info.r.master.parts].sort(), "Состав мастера");
      const uv = Object.values(info.m.source.uv).reduce((sum, row) => sum + row.triangles, 0);
      const corners = Object.values(report.coverage).reduce((sum, row) => sum + row.uv, 0);
      assert.equal(corners, 3 * uv, "Покрытие UV исходника");
    } else {
      assert(report.views, "Нет условий съёмки");
      const expected = id === "baseline" ? info.r.master.parts : info.m.roundtrip.stats.objects;
      assert.deepEqual(report.stats.objects, [...expected].sort(), "Состав импорта");
    }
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
      const python = execFileSync("python3.12", ["-I", "-B", "-c", "import sys; print(sys.executable)"],
        { encoding: "utf8" }).trim();
      assert(isAbsolute(python), "Путь интерпретатора");
      if (!origin.reused) {
        command(run, "driver", python, ["-B", adapter, "bundle", trust], resolve(run));
      } else {
        const path = relative(realpathSync("work/pipeline"), realpathSync(replay));
        assert(path && !path.startsWith("..") && !path.includes("/"), "Требуется отдельный локальный запуск");
      }
      return verifyReceipt(replay, origin, python, process.env.BLENDER!, adapter, before, proof.outputs);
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
      const result = frames(values.reference!, root, plan, run, proof);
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
