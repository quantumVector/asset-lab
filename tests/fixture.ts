// Синтетика. Исходные координаты и укладка байтов не используют измеритель.
export function glb(json: object, bin: Buffer) {
  const text = Buffer.from(JSON.stringify(json));
  const aligned = (n: number) => Math.ceil(n / 4) * 4;
  const next = 20 + aligned(text.length);
  const out = Buffer.alloc(next + 8 + aligned(bin.length));
  out.write("glTF");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(next - 20, 12);
  out.write("JSON", 16);
  out.fill(32, 20, next);
  text.copy(out, 20);
  out.writeUInt32LE(aligned(bin.length), next);
  out.write("BIN\0", next + 4);
  bin.copy(out, next + 8);
  return out;
}

export function fixture(indexed = true, n = 6, mode?: number, points = 6) {
  const coords = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 1, 1],
    [0, 0, 1],
  ];
  const count = indexed ? points : n;
  const bin = Buffer.alloc(80);
  coords.flat().forEach((x, i) => bin.writeFloatLE(x, i * 4));
  bin.set([0, 1, 2, 3, 4, 5], 72);
  const position = {
    bufferView: 0,
    componentType: 5126,
    count,
    type: "VEC3",
    min: [0, 0, 0],
    max: [+(count >= 2), +(count >= 3), +(count >= 5)],
  };
  const primitive = { attributes: { POSITION: indexed ? 1 : 0 }, indices: indexed ? 0 : undefined, mode };
  const doc = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: 80 }],
    bufferViews: [
      { buffer: 0, byteLength: 72 },
      { buffer: 0, byteOffset: 72, byteLength: 8 },
    ],
    accessors: indexed
      ? [{ bufferView: 1, componentType: 5121, count: n, type: "SCALAR" }, position]
      : [position],
    meshes: [{ primitives: [primitive] }],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  return { bin, doc, primitive, position, bytes: () => glb(doc, bin) };
}
