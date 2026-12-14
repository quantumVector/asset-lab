import { check, ref, GlbError, type Document, type Primitive } from "./container.ts";

const widths = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
type Component = keyof typeof widths;
const lengths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

export function decode(doc: Document, bin: Buffer) {
  const roles = new Map<number, string>();
  const mark = (i: number, role: string) => {
    const path = "bufferViews." + i;
    const view = ref(doc.bufferViews, i, path);
    check(!roles.has(i) || roles.get(i) === role, path, role, roles.get(i));
    roles.set(i, role);
    if (role !== "vertex")
      check(view.byteStride === undefined, path + ".byteStride", "отсутствует", view.byteStride);
    if (view.target !== undefined)
      check(role === (view.target === 34962 ? "vertex" : "index"), path + ".target", role, view.target);
  };
  for (const image of doc.images) mark(image.bufferView, "image");
  const vertexAccessor = new Map<number, number>();
  for (const m of doc.meshes)
    for (const p of m.primitives) {
      for (const i of Object.values(p.attributes)) {
        const v = doc.accessors[i]?.bufferView;
        if (v === undefined) continue;
        mark(v, "vertex");
        const previous = vertexAccessor.get(v);
        if (previous !== undefined && previous !== i)
          check(doc.bufferViews[v].byteStride !== undefined, "bufferViews." + v + ".byteStride",
            "явный шаг для разных вершинных accessor", [previous, i]);
        vertexAccessor.set(v, i);
      }
      if (p.indices !== undefined) {
        const v = doc.accessors[p.indices]?.bufferView;
        if (v !== undefined) mark(v, "index");
      }
    }
  function read(
    viewId: number,
    offset: number,
    type: Component,
    count: number,
    width: number,
    path: string,
    write: (i: number, j: number, value: number) => void,
  ) {
    const view = ref(doc.bufferViews, viewId, path + ".bufferView");
    const unit = widths[type],
      start = view.byteOffset + offset;
    const stride = view.byteStride ?? unit * width;
    check(
      offset % unit === 0 && start % unit === 0 && stride % unit === 0 && stride >= unit * width,
      path,
      "выравнивание и шаг компонента",
      { offset, start, stride },
    );
    if (roles.get(viewId) === "vertex") {
      check(offset % 4 === 0 && (count === 1 || stride % 4 === 0), path, "выравнивание вершин 4", {
        offset,
        stride,
      });
    }
    check(offset + (count - 1) * stride + unit * width <= view.byteLength, path, "диапазон bufferView", {
      offset,
      stride,
      count,
      width,
    });
    for (let i = 0; i < count; i++)
      for (let j = 0; j < width; j++) {
        const at = start + i * stride + j * unit;
        const value =
          type === 5126
            ? bin.readFloatLE(at)
            : type === 5120 || type === 5122
              ? bin.readIntLE(at, unit)
              : bin.readUIntLE(at, unit);
        check(Number.isFinite(value), path + "." + i + "." + j, "конечное число", String(value));
        write(i, j, value);
      }
  }
  let components = 0;
  return doc.accessors.map((a, i) => {
    const path = "accessors." + i;
    if (a.type.startsWith("MAT")) throw new GlbError(path, "скаляр или вектор", a.type, "UNSUPPORTED");
    const width = lengths[a.type];
    components += a.count * width;
    if (components > 32_000_000) throw new GlbError(path, "до 32 млн компонентов", components, "UNSUPPORTED");
    check(!a.normalized || a.componentType < 5125, path + ".normalized", "целые 8/16 бит", a.componentType);
    const data = new Float64Array(a.count * width);
    const set = (n: number, j: number, x: number) => {
      data[n * width + j] = x;
    };
    if (a.bufferView !== undefined) {
      read(a.bufferView, a.byteOffset ?? 0, a.componentType, a.count, width, path, set);
    } else
      check(a.byteOffset === undefined, path + ".byteOffset", "отсутствует без bufferView", a.byteOffset);
    if (a.sparse) {
      const { count, indices, values } = a.sparse;
      const key = path + ".sparse";
      check(count <= a.count, key + ".count", "не больше count", count);
      mark(indices.bufferView, "sparse");
      mark(values.bufferView, "sparse");
      const slots: number[] = [];
      read(
        indices.bufferView,
        indices.byteOffset,
        indices.componentType,
        count,
        1,
        key + ".indices",
        (n, _, x) => {
          check(
            x < a.count && x > (slots[n - 1] ?? -1),
            key + ".indices." + n,
            "возрастающий индекс в диапазоне",
            x,
          );
          slots.push(x);
        },
      );
      read(values.bufferView, values.byteOffset, a.componentType, count, width, key + ".values", (n, j, x) =>
        set(slots[n], j, x),
      );
    }
    for (const k of ["min", "max"] as const) {
      const expected = a[k];
      if (!expected) continue;
      const values = Array<number>(width).fill(k === "min" ? Infinity : -Infinity);
      const choose = k === "min" ? Math.min : Math.max;
      for (let n = 0; n < data.length; n++) values[n % width] = choose(values[n % width], data[n]);
      check(
        expected.length === width &&
          expected.every((v, j) => (a.componentType === 5126 ? Math.fround(v) : v) === values[j]),
        path + "." + k,
        JSON.stringify(values),
        expected,
      );
    }
    if (a.normalized) {
      const max = ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 } as Record<number, number>)[
        a.componentType
      ];
      for (let n = 0; n < data.length; n++) data[n] = Math.max(-1, data[n] / max);
    }
    return { ...a, data, width };
  });
}
export type Decoded = ReturnType<typeof decode>;

export function attributes(p: Primitive, path: string, decoded: Decoded) {
  const pos = ref(decoded, p.attributes.POSITION, path + ".attributes.POSITION");
  check(pos.min && pos.max, path + ".attributes.POSITION", "min и max", { min: pos.min, max: pos.max });
  for (const [key, index] of Object.entries(p.attributes)) {
    const at = path + ".attributes." + key;
    const set = /^(TEXCOORD|COLOR|JOINTS|WEIGHTS)_(\d+)$/.exec(key);
    if (set) {
      const n = Number(set[2]);
      check(
        Number.isSafeInteger(n) && String(n) === set[2] &&
          (n === 0 || Object.hasOwn(p.attributes, set[1] + "_" + (n - 1))),
        at, "наборы подряд от 0 без ведущих нулей", key,
      );
    }
    const a = ref(decoded, index, at);
    check(a.count === pos.count, at + ".count", String(pos.count), a.count);
    const float = a.componentType === 5126;
    const uint = a.componentType === 5121 || a.componentType === 5123;
    const unit = float || (uint && a.normalized);
    const ok = ["POSITION", "NORMAL"].includes(key)
      ? float && a.type === "VEC3"
      : key === "TANGENT"
        ? float && a.type === "VEC4"
        : /^TEXCOORD_\d+$/.test(key)
          ? unit && a.type === "VEC2"
          : /^COLOR_\d+$/.test(key)
            ? unit && ["VEC3", "VEC4"].includes(a.type)
            : /^JOINTS_\d+$/.test(key)
              ? uint && !a.normalized && a.type === "VEC4"
              : /^WEIGHTS_\d+$/.test(key)
                ? unit && a.type === "VEC4"
                : key.startsWith("_") && a.componentType !== 5125;
    check(ok, at, "тип атрибута glTF", {
      type: a.type,
      componentType: a.componentType,
      normalized: a.normalized,
    });
    if (key === "NORMAL" || key === "TANGENT")
      for (let n = 0; n < a.data.length; n += a.width) {
        const d = a.data;
        check(
          Math.abs(Math.hypot(d[n], d[n + 1], d[n + 2]) - 1) < 0.001 &&
            (key === "NORMAL" || Math.abs(d[n + 3]) === 1),
          at,
          "единичное направление",
          Array.from(d.subarray(n, n + a.width)),
        );
      }
    if (key.startsWith("TEXCOORD_") || key.startsWith("COLOR_"))
      check(
        a.data.every((v) => v >= 0 && v <= 1),
        at,
        "[0,1] в базовом профиле",
        a.data.find((v) => v < 0 || v > 1),
      );
  }
  if (p.indices === undefined) return { pos, indices: undefined };
  const a = ref(decoded, p.indices, path + ".indices");
  check(
    a.type === "SCALAR" && [5121, 5123, 5125].includes(a.componentType) && !a.normalized,
    path + ".indices",
    "ненормализованный SCALAR без знака",
    { type: a.type, component: a.componentType },
  );
  const limit = Math.min(pos.count, 2 ** (widths[a.componentType] * 8) - 1);
  for (const [i, v] of a.data.entries())
    check(v < limit, path + ".indices." + i, `индекс меньше ${limit}`, v);
  return { pos, indices: a.data };
}
