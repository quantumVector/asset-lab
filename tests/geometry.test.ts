import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../packages/asset-pipeline/analyze.ts";
import { GlbError } from "../packages/asset-pipeline/container.ts";
import { fixture, glb } from "./fixture.ts";

function rejects(bytes: Buffer, code = "INVALID") {
  assert.throws(
    () => analyze(bytes),
    (e) => e instanceof GlbError && e.code === code && !!e.path && !!e.expected && e.actual !== undefined,
  );
}

for (const indexed of [true, false]) {
  for (const [mode, expected, bad] of [
    [0, 0, 0],
    [1, 0, 3],
    [2, 0, 1],
    [3, 0, 1],
    [4, 2, 5],
    [5, 4, 2],
    [6, 4, 2],
  ]) {
    test(`mode=${mode} indexed=${indexed} N=6`, () => {
      const a = analyze(fixture(indexed, 6, mode).bytes());
      assert.equal(a.unique_triangles, expected);
      assert.equal(a.scene_triangles, expected);
    });
    test(`mode=${mode} indexed=${indexed} N=${bad} INVALID`, () =>
      rejects(fixture(indexed, bad, mode).bytes()));
  }
}

test("indices 0, N не равен POSITION, режим 4 по умолчанию", () => {
  const f = fixture(true, 6, undefined, 4);
  f.bin.set([0, 1, 2, 2, 3, 0], 72);
  const { mode, N, T, nondegenerate } = analyze(f.bytes()).primitives[0];
  assert.deepEqual([mode, N, T, nondegenerate], [4, 6, 2, 2]);
  assert.equal(analyze(fixture(false).bytes()).scene_triangles, 2);
  rejects(fixture(false, 4).bytes());
  f.bin.set([0, 1, 2, 2, 2, 3], 72);
  const p = analyze(f.bytes()).primitives[0];
  assert.deepEqual([p.T, p.nondegenerate, p.repeated, p.degenerate], [2, 1, 1, 1]);
});
test("R004-T02 · разные сцены, экземпляры, вложенность, явный выбор", () => {
  const f = fixture();
  Object.assign(f.doc, {
    nodes: [
      { children: [1, 2], translation: [5, 0, 0] },
      { mesh: 0 },
      { mesh: 0, translation: [2, 0, 0] },
      { mesh: 0 },
    ],
    scenes: [{ nodes: [0] }, { nodes: [3] }],
  });
  const a = analyze(f.bytes()),
    b = analyze(f.bytes(), 1);
  assert.deepEqual(
    [a.unique_meshes, a.mesh_primitives, a.unique_triangles, a.scene_triangles, b.scene_triangles],
    [1, 1, 2, 4, 2],
  );
  assert.deepEqual([a.mesh_nodes, b.mesh_nodes, a.nodes, b.nodes], [2, 1, 3, 1]);
  assert.deepEqual(a.bounds, [
    [5, 0, 0],
    [8, 1, 1],
  ]);
  assert.equal(a.measured_draw_calls, null);
  assert.throws(() => analyze(f.bytes(), 2), GlbError);
  Reflect.deleteProperty(f.doc, "scene");
  rejects(f.bytes(), "SCENE_REQUIRED");
  assert.equal(analyze(f.bytes(), 1).scene_triangles, 2);
});
test("общие данные, неиспользуемые меши и недостижимые узлы", () => {
  const f = fixture();
  f.doc.meshes.push({ primitives: [f.primitive, f.primitive] });
  f.doc.nodes.push({ mesh: 1 });
  const a = analyze(f.bytes());
  assert.deepEqual([a.unique_meshes, a.mesh_primitives, a.unique_triangles, a.scene_triangles], [2, 3, 6, 2]);
});
test("независимые описания при общем accessor · контроль 5988", () => {
  const f = fixture();
  const bin = Buffer.alloc(72 + 324 + 168 + 324);
  f.bin.copy(bin, 0, 0, 72);
  const ns = [324, 168, 324];
  const refs = [...Array(42).fill(0), ...Array(24).fill(1), 2];
  const doc = {
    ...f.doc,
    buffers: [{ byteLength: 888 }],
    bufferViews: [
      f.doc.bufferViews[0],
      ...ns.map((byteLength, i) => ({ buffer: 0, byteLength, byteOffset: [72, 396, 564][i] })),
    ],
    accessors: [
      f.position,
      ...ns.map((count, i) => ({ type: "SCALAR", count, componentType: 5121, bufferView: i + 1 })),
    ],
    meshes: refs.map((n) => ({ primitives: [{ attributes: { POSITION: 0 }, indices: n + 1 }] })),
    nodes: refs.map((_, mesh) => ({ mesh })),
    scenes: [{ nodes: refs.map((_, i) => i) }],
  };
  const a = analyze(glb(doc, bin));
  assert.deepEqual([a.mesh_primitives, a.unique_triangles, a.scene_triangles], [67, 5988, 5988]);
});
test("sparse поверх нулевой базы, смещения и порядок", () => {
  const f = fixture(false, 3);
  f.bin.set([1, 2], 72);
  Reflect.deleteProperty(f.position, "bufferView");
  Object.assign(f.position, {
    sparse: {
      count: 2,
      indices: { bufferView: 1, componentType: 5121 },
      values: { bufferView: 0, byteOffset: 12 },
    },
  });
  assert.equal(analyze(f.bytes()).primitives[0].min_area_m2, 0.5);
  f.bin.set([2, 1], 72);
  rejects(f.bytes());
  f.bin.set([1, 3], 72);
  rejects(f.bytes());
});
test("нулевая инициализация и чередование с шагом", () => {
  const f = fixture(false, 3);
  Reflect.deleteProperty(f.position, "bufferView");
  f.position.max = [0, 0, 0];
  assert.equal(analyze(f.bytes()).primitives[0].degenerate, 1);
  const g = fixture(false, 3);
  Object.assign(g.doc.bufferViews[0], { byteStride: 16 });
  g.bin.copyWithin(32, 24, 36);
  g.bin.copyWithin(16, 12, 24);
  assert.equal(analyze(g.bytes()).primitives[0].min_area_m2, 0.5);
});
test("матрица, поворот и масштаб", () => {
  const f = fixture();
  Object.assign(f.doc.nodes[0], { rotation: [0, 0, 1, 0], scale: [2, 1, 1] });
  assert.deepEqual(analyze(f.bytes()).bounds, [
    [-2, -1, 0],
    [0, 0, 1],
  ]);
  Object.assign(f.doc, { nodes: [{ mesh: 0, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 1, 0, 1] }] });
  assert.deepEqual(analyze(f.bytes()).bounds, [
    [5, 1, 0],
    [6, 2, 1],
  ]);
});

const invalid: Record<string, (f: ReturnType<typeof fixture>) => void> = {
  POSITION: (f) => Reflect.deleteProperty(f.primitive.attributes, "POSITION"),
  accessor: (f) => (f.primitive.indices = 2),
  nullIndex: (f) => Object.assign(f.primitive, { indices: null }),
  count: (f) => Reflect.deleteProperty(f.position, "count"),
  mode7: (f) => (f.primitive.mode = 7),
  modeNull: (f) => Object.assign(f.primitive, { mode: null }),
  index: (f) => (f.bin[72] = 6),
  restart: (f) => (f.bin[72] = 255),
  normalized: (f) => Object.assign(f.doc.accessors[0], { normalized: true }),
  nan: (f) => f.bin.writeFloatLE(NaN),
  bounds: (f) => (f.position.max[0] = 2),
  stride: (f) => Object.assign(f.doc.bufferViews[0], { byteStride: 8 }),
  offset: (f) => Object.assign(f.position, { byteOffset: 1 }),
  length: (f) => (f.doc.bufferViews[0].byteLength = 71),
  uri: (f) => Object.assign(f.doc.buffers[0], { uri: "file.bin" }),
  cycle: (f) => Object.assign(f.doc.nodes[0], { children: [0] }),
  parents: (f) => Object.assign(f.doc, { nodes: [{ children: [2] }, { children: [2] }, { mesh: 0 }] }),
  duplicate: (f) => f.doc.scenes[0].nodes.push(0),
  mesh: (f) => (f.doc.nodes[0].mesh = 1),
  scene: (f) => (f.doc.scene = 1),
  material: (f) => Object.assign(f.primitive, { material: 0 }),
  attribute: (f) => Object.assign(f.primitive.attributes, { TEXCOORD_0: 0 }),
};
for (const [name, mutate] of Object.entries(invalid))
  test("INVALID " + name, () => {
    const f = fixture();
    mutate(f);
    rejects(f.bytes());
  });
test("повреждения контейнера и индекс 4 из четырёх", () => {
  const f = fixture(true, 6, 4, 4);
  f.bin.set([0, 1, 2, 2, 3, 4], 72);
  rejects(f.bytes());
  const b = fixture().bytes();
  rejects(b.subarray(0, -1));
  for (const offset of [0, 4, 8, 12, 16, 20]) {
    const copy = Buffer.from(b);
    copy[offset] ^= 255;
    rejects(copy);
  }
});
for (const name of [
  "EXT_mesh_gpu_instancing",
  "EXT_meshopt_compression",
  "KHR_draco_mesh_compression",
  "KHR_mesh_quantization",
  "EXT_unknown",
]) {
  test("UNSUPPORTED " + name, () => {
    const f = fixture();
    Object.assign(f.doc.nodes[0], { extensions: { [name]: {} } });
    rejects(f.bytes(), "UNSUPPORTED");
    Object.assign(f.doc, { extensionsUsed: [name], extensionsRequired: [name] });
    rejects(f.bytes(), "UNSUPPORTED");
  });
}

test("JSON без BIN, нулевая инициализация", () => {
  const f = fixture(false, 3);
  Reflect.deleteProperty(f.position, "bufferView");
  Reflect.deleteProperty(f.doc, "buffers");
  Reflect.deleteProperty(f.doc, "bufferViews");
  f.position.max = [0, 0, 0];
  const b = f.bytes();
  const header = b.subarray(0, 20 + b.readUInt32LE(12));
  header.writeUInt32LE(header.length, 8);
  assert.equal(analyze(header).primitives[0].degenerate, 1);
});
test("максимальный индекс запрещён даже при достаточном числе позиций", () => {
  const f = fixture(true, 3);
  Reflect.deleteProperty(f.position, "bufferView");
  f.position.count = 256;
  f.position.max = [0, 0, 0];
  f.bin[72] = 254;
  assert.equal(analyze(f.bytes()).scene_triangles, 1);
  f.bin[72] = 255;
  rejects(f.bytes());
});
test("перечни расширений и необязательный материал", () => {
  const f = fixture();
  Object.assign(f.doc, { extensionsUsed: ["KHR_materials_unlit"] });
  rejects(f.bytes());
  Object.assign(f.doc, { materials: [{ extensions: { KHR_materials_unlit: {} } }] });
  assert.equal(analyze(f.bytes()).scene_triangles, 2);
  Object.assign(f.doc, { extensionsRequired: ["KHR_materials_unlit"] });
  rejects(f.bytes(), "UNSUPPORTED");
});
test("ссылки и данные NORMAL и TEXCOORD_0", () => {
  const f = fixture(false, 3);
  const b = Buffer.alloc(120);
  f.bin.copy(b, 0, 0, 36);
  for (const i of [44, 56, 68]) b.writeFloatLE(1, i);
  b.writeFloatLE(1, 80);
  b.writeFloatLE(1, 88);
  b.writeFloatLE(1, 92);
  const doc = {
    ...f.doc,
    buffers: [{ byteLength: b.length }],
    bufferViews: [
      { buffer: 0, byteLength: 72, byteStride: 12 },
      { buffer: 0, byteOffset: 72, byteLength: 24 },
    ],
    accessors: [
      f.position,
      { type: "VEC3", componentType: 5126, bufferView: 0, byteOffset: 36, count: 3 },
      { type: "VEC2", componentType: 5126, bufferView: 1, byteOffset: 0, count: 3 },
    ],
  };
  Object.assign(f.primitive.attributes, { NORMAL: 1, TEXCOORD_0: 2 });
  assert.equal(analyze(glb(doc, b)).primitives[0].min_normal_dot, 1);
  b.writeFloatLE(1.25, 80);
  rejects(glb(doc, b));
  b.writeFloatLE(1, 80);
  b.writeFloatLE(0, 44);
  rejects(glb(doc, b));
  b.writeFloatLE(1, 44);
  doc.accessors[2].count = 2;
  rejects(glb(doc, b));
});

test("R005-02: повтор accessor и разные accessor без шага", () => {
  const f = fixture();
  Object.assign(f.primitive.attributes, { _EXTRA: 1 });
  assert.equal(analyze(f.bytes()).scene_triangles, 2);
  f.doc.accessors.push({ ...f.position });
  Object.assign(f.primitive.attributes, { _EXTRA: 2 });
  rejects(f.bytes());
  Object.assign(f.doc.bufferViews[0], { byteStride: 12 });
  assert.equal(analyze(f.bytes()).scene_triangles, 2);
});

for (const set of ["TEXCOORD", "COLOR", "JOINTS", "WEIGHTS"])
  test("R005-02: нумерация " + set, () => {
    const f = fixture();
    Object.assign(f.doc, { accessors: [...f.doc.accessors, {
      type: set === "TEXCOORD" ? "VEC2" : "VEC4", componentType: set === "JOINTS" ? 5121 : 5126, count: 6,
    }] });
    const attributes = { ...f.primitive.attributes };
    for (const suffix of ["1", "00", "01"]) {
      f.primitive.attributes = { ...attributes, [set + "_" + suffix]: 2 };
      rejects(f.bytes());
    }
    f.primitive.attributes = { ...attributes, [set + "_0"]: 2, [set + "_2"]: 2 };
    rejects(f.bytes());
    Object.assign(f.primitive.attributes, { [set + "_1"]: 2 });
    assert.equal(analyze(f.bytes()).scene_triangles, 2);
  });

test("R005-03: локальное отражение допустимо, сдвиг нет", () => {
  const f = fixture();
  const matrix = [-1,0,0,0, 0,2,0,0, 0,0,3,0, 0,0,0,1];
  Object.assign(f.doc.nodes[0], { matrix });
  assert.deepEqual(analyze(f.bytes()).bounds, [[-1, 0, 0], [0, 2, 3]]);
  for (const index of [4, 8, 9]) {
    matrix[index] = 1;
    rejects(f.bytes());
    matrix[index] = 0;
  }
});

test("R005-03: каждое применение unlit требует материала и объекта", () => {
  const f = fixture();
  const material = { extensions: { KHR_materials_unlit: {} } };
  Object.assign(f.doc, { extensionsUsed: ["KHR_materials_unlit"], materials: [material, material] });
  assert.equal(analyze(f.bytes()).scene_triangles, 2);
  for (const value of [null, [], false, 1, ""]) {
    Object.assign(f.doc, { materials: [{ extensions: { KHR_materials_unlit: value } }, material] });
    rejects(f.bytes());
  }
  Object.assign(f.doc, { materials: [material] });
  Object.assign(f.doc.nodes[0], material);
  rejects(f.bytes());
});

test("R005-03: коллинеарность и допуск при экстремальных масштабах", () => {
  const f = fixture();
  const matrix = (a: number[], b: number[], c = [0, 0, 1]) => {
    Object.assign(f.doc.nodes[0], { matrix: [...a, 0, ...b, 0, ...c, 0, 0, 0, 0, 1] });
    return f.bytes();
  };
  for (const n of [Number.MIN_VALUE, 1e-200, 1, 1e300, 1.4e308, Number.MAX_VALUE]) {
    rejects(matrix([n, n, 0], [-1, -1, 0]));
    rejects(matrix([0, 0, 0], [n, 0, n], [1, 0, 1]));
    rejects(matrix([n, n, 0], [-1 + 2.01e-6, 1, 0]));
    assert.equal(analyze(matrix([n, n, 0], [-1 + 1.99e-6, 1, 0])).scene_triangles, 2);
    assert.equal(analyze(matrix([-n, 0, 0], [0, n, 0], [0, 0, 0])).scene_triangles, 2);
  }
  assert.equal(analyze(matrix([0, 0, 0], [0, 0, 0], [0, 0, 0])).scene_triangles, 2);
  rejects(matrix([Number.MAX_VALUE, 0, 0], [1.001e-6, 1, 0]));
  assert.equal(analyze(matrix([Number.MIN_VALUE, 0, 0], [1e-6, 1, 0])).scene_triangles, 2);
});

test("R005-03: произведение корректных TRS не обязано иметь ортогональные оси", () => {
  const f = fixture();
  Object.assign(f.doc.nodes[0], { scale: [Number.MAX_VALUE, 1, 1] });
  assert.equal(analyze(f.bytes()).bounds?.[1][0], Number.MAX_VALUE);
  Object.assign(f.doc, { nodes: [
    { scale: [2, 3, 4], children: [1] },
    { mesh: 0, rotation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)] },
  ] });
  const { scene_triangles, bounds } = analyze(f.bytes());
  assert.equal(scene_triangles, 2);
  assert(bounds && Math.abs(bounds[1][1] - 3 * Math.SQRT2) < 1e-12);
});

for (const axis of [0, 1, 2]) {
  test("R005-07: диапазон конечных координат по оси " + axis, () => {
    const f = fixture();
    f.bin.writeFloatLE(-1, 4 * axis);
    f.position.min[axis] = -1;
    for (const n of [Number.MIN_VALUE, 8e307, -8e307, Number.MAX_VALUE / 2, 1e308, -1e308]) {
      const scale = [1, 1, 1];
      scale[axis] = n;
      Object.assign(f.doc.nodes[0], { scale });
      if (Math.abs(n) === 1e308) {
        assert.throws(() => analyze(f.bytes()), (err) =>
          err instanceof GlbError && err.code === "INVALID" && err.path === "dimensions." + axis);
      } else {
        assert.equal(analyze(f.bytes()).dimensions?.[axis], 2 * Math.abs(n));
      }
    }
  });
}

test("R005-07: переполнение промежуточной матрицы и сдвига, конечная граница", () => {
  const f = fixture();
  const max = Number.MAX_VALUE;
  Object.assign(f.doc.nodes[0], { scale: [max, 1, 1] });
  assert.deepEqual(analyze(f.bytes()).dimensions, [max, 1, 1]);
  Object.assign(f.doc.nodes[0], { translation: [max, 0, 0] });
  assert.throws(() => analyze(f.bytes()), /конечная координата/);
  // Даже у дочернего узла без меша переполнение не должно остаться незамеченным.
  Object.assign(f.doc, { nodes: [{ scale: [max, 1, 1], mesh: 0, children: [1] }, { scale: [2, 1, 1] }] });
  assert.throws(() => analyze(f.bytes()), /конечная мировая матрица/);
  Object.assign(f.doc, { nodes: [{ translation: [max, 0, 0], children: [1] }, { translation: [max, 0, 0], mesh: 0 }] });
  assert.throws(() => analyze(f.bytes()), /конечная мировая матрица/);
});
