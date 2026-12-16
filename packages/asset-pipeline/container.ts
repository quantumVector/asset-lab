import { parseJson } from "./json.ts";
import { z } from "zod";

export class GlbError extends Error {
  readonly code: "INVALID" | "UNSUPPORTED" | "SCENE_REQUIRED";
  readonly path: string;
  readonly expected: string;
  readonly actual: unknown;
  constructor(path: string, expected: string, actual: unknown, code: GlbError["code"] = "INVALID") {
    super(`${code} ${path}: ожидалось ${expected}, получено ${JSON.stringify(actual)?.slice(0, 256)}`);
    this.code = code;
    this.path = path;
    this.expected = expected;
    this.actual = actual === undefined ? "<отсутствует>" : actual;
  }
}

export function check(ok: unknown, path: string, expected: string, actual: unknown): asserts ok {
  if (!ok) throw new GlbError(path, expected, actual);
}
export function ref<T>(items: T[], index: number, path: string): T {
  check(
    Number.isSafeInteger(index) && index >= 0 && index < items.length,
    path,
    `индекс [0, ${items.length})`,
    index,
  );
  return items[index];
}

const uint = z.int().nonnegative();
const offset = uint.default(0);
const count = z.int().positive();
const tuple = (n: number) => z.array(z.number()).length(n);
const named = { name: z.string().optional() };
const component = z.literal([5120, 5121, 5122, 5123, 5125, 5126]);
const unsigned = z.literal([5121, 5123, 5125]);
const storage = { bufferView: uint, byteOffset: offset };
const accessor = z.object({
  type: z.enum(["SCALAR", "VEC2", "VEC3", "VEC4", "MAT2", "MAT3", "MAT4"]),
  componentType: component,
  count,
  normalized: z.boolean().default(false),
  bufferView: uint.optional(),
  byteOffset: uint.optional(),
  min: z.array(z.number()).optional(),
  max: z.array(z.number()).optional(),
  sparse: z
    .object({
      count,
      indices: z.object({ ...storage, componentType: unsigned }),
      values: z.object(storage),
    })
    .optional(),
});
const list = <T extends z.ZodType>(item: T) => z.array(item).min(1).default([]);
const texture = z.looseObject({ index: uint, texCoord: uint.optional() }).optional();
const factor = z.number().min(0).max(1);
const material = z.looseObject({
  ...named,
  alphaMode: z.enum(["OPAQUE", "MASK", "BLEND"]).optional(),
  doubleSided: z.boolean().optional(),
  normalTexture: texture,
  occlusionTexture: texture,
  emissiveTexture: texture,
  pbrMetallicRoughness: z
    .looseObject({
      baseColorTexture: texture,
      metallicRoughnessTexture: texture,
      metallicFactor: factor.optional(),
      roughnessFactor: factor.optional(),
      baseColorFactor: z.array(factor).length(4).optional(),
    })
    .optional(),
});
const document = z.object({
  asset: z.object({ version: z.literal("2.0"), minVersion: z.literal("2.0").optional() }),
  buffers: z
    .array(z.object({ byteLength: count, uri: z.never().optional() }))
    .length(1)
    .optional(),
  bufferViews: list(
    z.object({
      buffer: z.literal(0),
      byteOffset: offset,
      byteLength: count,
      byteStride: z.int().min(4).max(252).multipleOf(4).optional(),
      target: z.literal([34962, 34963]).optional(),
    }),
  ),
  accessors: z.array(accessor).min(1),
  meshes: z
    .array(
      z.object({
        ...named,
        primitives: z
          .array(
            z.object({
              attributes: z.record(z.string(), uint),
              indices: uint.optional(),
              material: uint.optional(),
              mode: uint.max(6).default(4),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
  nodes: list(
    z.object({
      ...named,
      mesh: uint.optional(),
      children: list(uint),
      matrix: tuple(16).optional(),
      translation: tuple(3).optional(),
      rotation: tuple(4).optional(),
      scale: tuple(3).optional(),
    }),
  ),
  scene: uint.optional(),
  scenes: list(z.object({ ...named, nodes: list(uint) })),
  images: list(
    z.object({
      ...named,
      uri: z.never().optional(),
      bufferView: uint,
      mimeType: z.enum(["image/png", "image/jpeg"]),
    }),
  ),
  textures: list(z.object({ source: uint, sampler: uint.optional() })),
  samplers: list(
    z.looseObject({
      magFilter: z.literal([9728, 9729]).optional(),
      minFilter: z.literal([9728, 9729, 9984, 9985, 9986, 9987]).optional(),
      wrapS: z.literal([33071, 33648, 10497]).optional(),
      wrapT: z.literal([33071, 33648, 10497]).optional(),
    }),
  ),
  materials: list(material),
});
export type Document = z.infer<typeof document>;
export type Primitive = Document["meshes"][number]["primitives"][number];

function extensions(raw: Record<string, unknown>) {
  const found = new Set<string>();
  function visit(obj: unknown, path: string) {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (k === "extras") continue;
      if (k === "extensions") {
        check(v && typeof v === "object" && !Array.isArray(v), path + ".extensions", "объект", v);
        for (const [name, value] of Object.entries(v)) {
          const at = path + ".extensions." + name;
          if (name !== "KHR_materials_unlit")
            throw new GlbError(at, "базовый профиль", name, "UNSUPPORTED");
          check(Array.isArray(raw.materials) && raw.materials.includes(obj),
            at, "расширение материала", path);
          check(value && typeof value === "object" && !Array.isArray(value), at, "объект", value);
          found.add(name);
        }
      }
      visit(v, path + "." + k);
    }
  }
  visit(raw, "$");
  function names(key: string) {
    const v = raw[key];
    if (v === undefined) return [];
    check(
      Array.isArray(v) &&
        v.length &&
        v.every((x) => typeof x === "string" && x.length) &&
        new Set(v).size === v.length,
      key,
      "уникальные имена",
      v,
    );
    return v as string[];
  }
  const used = names("extensionsUsed"),
    required = names("extensionsRequired");
  for (const name of new Set([...found, ...required, ...used])) {
    const path = required.includes(name) ? "extensionsRequired" : "extensionsUsed";
    // Разрешено только явно опциональное расширение освещения материала.
    if (name !== "KHR_materials_unlit" || required.includes(name))
      throw new GlbError(path, "базовый профиль", name, "UNSUPPORTED");
    check(
      used.includes(name) && found.has(name),
      path,
      "заявленное расширение материала",
      name,
    );
  }
  for (const key of ["skins", "animations", "cameras"]) {
    if (key in raw) throw new GlbError(key, "статическая модель", key, "UNSUPPORTED");
  }
  return used;
}

export function split(bytes: Buffer) {
  const u32 = (at: number) => bytes.readUInt32LE(at);
  check(bytes.length >= 20 && u32(0) === 0x46546c67, "header.magic", "glTF", bytes.subarray(0, 4).toString());
  check(u32(4) === 2, "header.version", "2", u32(4));
  check(u32(8) === bytes.length, "header.length", String(bytes.length), u32(8));
  let at = 12;
  function chunk(type: number) {
    check(at + 8 <= bytes.length, "chunk", "заголовок", at);
    const len = u32(at);
    check(u32(at + 4) === type, "chunk.type", String(type), u32(at + 4));
    at += 8;
    check(len % 4 === 0 && at + len <= bytes.length, "chunk.length", "выровнено в GLB", len);
    const start = at;
    at += len;
    return bytes.subarray(start, at);
  }
  const json = chunk(0x4e4f534a);
  let raw;
  try {
    raw = parseJson(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    throw new GlbError("JSON", "UTF-8 JSON", "ошибка разбора");
  }
  check(raw && typeof raw === "object" && !Array.isArray(raw), "$", "объект", raw);
  const used = extensions(raw);
  for (const [i, node] of (Array.isArray(raw.nodes) ? raw.nodes : []).entries()) {
    for (const k of ["skin", "weights", "camera"])
      if (node && Object.hasOwn(node, k))
        throw new GlbError(`nodes.${i}.${k}`, "статический узел", k, "UNSUPPORTED");
  }
  for (const [i, m] of (Array.isArray(raw.meshes) ? raw.meshes : []).entries()) {
    if (
      m?.weights !== undefined ||
      (Array.isArray(m?.primitives) && m.primitives.some((p: unknown) => p && Object.hasOwn(p, "targets")))
    )
      throw new GlbError(`meshes.${i}`, "статический меш", "morph", "UNSUPPORTED");
  }
  const parsed = document.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new GlbError(
      issue.path.join("."),
      issue.message,
      issue.path.reduce((x, key) => x?.[key], raw),
    );
  }
  const doc = parsed.data;
  const hasBin = at !== bytes.length;
  const bin = hasBin ? chunk(0x004e4942) : Buffer.alloc(0);
  check(!hasBin || bin.length > 0, "BIN", "непустой блок", bin.length);
  check(at === bytes.length, "GLB", "только JSON и BIN", bytes.length - at);
  const n = doc.buffers?.[0].byteLength ?? 0;
  check(
    doc.buffers || (!doc.bufferViews.length && !bin.length),
    "buffers",
    "буфер для BIN или bufferView",
    doc.buffers,
  );
  check(
    bin.length === Math.ceil(n / 4) * 4 && bin.subarray(n).every((x) => x === 0),
    "BIN",
    "длина буфера с нулевым дополнением",
    bin.length,
  );
  for (const [i, v] of doc.bufferViews.entries())
    check(v.byteOffset + v.byteLength <= n, `bufferViews.${i}`, "внутри buffers.0", v);
  return { doc, bin: bin.subarray(0, n), used, jsonBytes: json.length };
}
