import { check, ref, split } from "./container.ts";
import { attributes, decode, type Decoded } from "./accessors.ts";
import { sceneMetrics } from "./scene.ts";
import { resources, sha } from "./images.ts";

function topology(mode: number, n: number, path: string) {
  const conditions = [n >= 1, n >= 2 && n % 2 === 0, n >= 2, n >= 2, n >= 3 && n % 3 === 0, n >= 3, n >= 3];
  check(
    conditions[mode],
    path + ".count",
    ["N≥1", "чётное N≥2", "N≥2", "N≥2", "N≥3 кратное 3", "N≥3", "N≥3"][mode],
    n,
  );
  return mode < 4 ? 0 : mode === 4 ? n / 3 : n - 2;
}

function quality(
  mode: number,
  t: number,
  pos: Float64Array,
  indices: Float64Array | undefined,
  uv?: Decoded[number],
  normals?: Decoded[number],
) {
  let repeated = 0,
    degenerate = 0,
    minArea = Infinity,
    minUV = Infinity,
    minDot = Infinity;
  const vertex = (n: number) => indices?.[n] ?? n;
  for (let i = 0; i < t; i++) {
    const j = mode === 4 ? 3 * i : i;
    let a = vertex(mode === 6 ? 0 : j),
      b = vertex(j + 1);
    const c = vertex(j + 2);
    if (mode === 5 && i % 2) [a, b] = [b, a];
    if (a === b || b === c || c === a) repeated++;
    const x = pos[3 * b] - pos[3 * a],
      y = pos[3 * b + 1] - pos[3 * a + 1],
      z = pos[3 * b + 2] - pos[3 * a + 2];
    const u = pos[3 * c] - pos[3 * a],
      v = pos[3 * c + 1] - pos[3 * a + 1],
      w = pos[3 * c + 2] - pos[3 * a + 2];
    const nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u;
    const magnitude = Math.hypot(nx, ny, nz);
    minArea = Math.min(minArea, magnitude / 2);
    if (magnitude / 2 <= 1e-12) degenerate++;
    if (normals && magnitude > 0) {
      const d = normals.data;
      for (const k of [3 * a, 3 * b, 3 * c])
        minDot = Math.min(minDot, (nx * d[k] + ny * d[k + 1] + nz * d[k + 2]) / magnitude);
    }
    if (uv) {
      const d = uv.data;
      const area =
        ((d[2 * c] - d[2 * a]) * (d[2 * b + 1] - d[2 * a + 1]) -
          (d[2 * b] - d[2 * a]) * (d[2 * c + 1] - d[2 * a + 1])) /
        2;
      minUV = Math.min(minUV, area);
    }
  }
  return {
    repeated,
    degenerate,
    nondegenerate: t - degenerate,
    min_area_m2: t ? minArea : null,
    min_uv_area: Number.isFinite(minUV) ? minUV : null,
    min_normal_dot: Number.isFinite(minDot) ? minDot : null,
  };
}

export function analyze(bytes: Buffer, selection?: number) {
  const { doc, bin, used, jsonBytes } = split(bytes);
  const data = decode(doc, bin);
  const { channels, stats } = resources(doc, bin);
  const modes = Array<number>(7).fill(0);
  const totals = doc.meshes.map(() => 0);
  const positions = new Set<number>();
  const primitives = doc.meshes.flatMap((m, mesh) =>
    m.primitives.map((p, primitive) => {
      const path = `meshes.${mesh}.primitives.${primitive}`;
      const { pos, indices } = attributes(p, path, data);
      const N = indices?.length ?? pos.count;
      const T = topology(p.mode, N, path);
      if (p.material !== undefined) {
        for (const uv of ref(channels, p.material, path + ".material")) {
          check(
            Object.hasOwn(p.attributes, "TEXCOORD_" + uv) && Object.hasOwn(p.attributes, "TEXCOORD_0"),
            path + ".attributes",
            "TEXCOORD_0 и UV материала",
            p.attributes,
          );
        }
      }
      modes[p.mode]++;
      totals[mesh] += T;
      positions.add(p.attributes.POSITION);
      return {
        mesh,
        primitive,
        material: p.material === undefined ? null : doc.materials[p.material].name,
        mode: p.mode,
        N,
        T,
        POSITION: pos.count,
        indexed: indices !== undefined,
        ...quality(p.mode, T, pos.data, indices, data[p.attributes.TEXCOORD_0], data[p.attributes.NORMAL]),
      };
    }),
  );
  return {
    tool: "AssetLab 1",
    sha256: sha(bytes),
    bytes: bytes.length,
    json_bytes: jsonBytes,
    bin_bytes: bin.length,
    unique_meshes: doc.meshes.length,
    mesh_primitives: primitives.length,
    unique_triangles: totals.reduce((n, t) => n + t, 0),
    positions: [...positions].reduce((n, i) => n + data[i].count, 0),
    modes,
    primitives,
    method: "Тройки по примитивам, векторное произведение в локальных осях glTF, площадь ≤ 1e-12 м²",
    extensions: used,
    accessors: data.length,
    bufferViews: doc.bufferViews.length,
    ...sceneMetrics(doc, data, totals, selection),
    ...stats,
  };
}
export type Analysis = ReturnType<typeof analyze>;
