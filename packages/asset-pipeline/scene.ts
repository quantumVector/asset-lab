import { check, ref, GlbError, type Document } from "./container.ts";
import type { Decoded } from "./accessors.ts";

// Столбцы glTF. Произведение parent * local.
function multiply(a: number[], b: number[]) {
  return b.map((_, i) => {
    const r = i % 4,
      c = i - r;
    return a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3];
  });
}
function local(n: Document["nodes"][number], i: number) {
  const path = "nodes." + i;
  if (n.matrix) {
    const m = n.matrix;
    check(
      !n.rotation && !n.scale && !n.translation && m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] === 1,
      path,
      "аффинная матрица без TRS",
      n,
    );
    // У локального R * S ненулевые столбцы попарно ортогональны при любом знаке масштаба.
    const axes = [0, 4, 8].map((start) => {
      const axis = m.slice(start, start + 3);
      // Даже у конечного столбца длина может переполниться или округлиться до MIN_VALUE.
      const max = Math.max(...axis.map(Math.abs));
      if (max === 0) return axis;
      const scaled = axis.map((x) => x / max);
      const length = Math.hypot(...scaled);
      return scaled.map((x) => x / length);
    });
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      const dot = axes[a].reduce((sum, x, j) => sum + x * axes[b][j], 0);
      check(Math.abs(dot) <= 1e-6, path + ".matrix", "TRS без сдвига осей", dot);
    }
    return m;
  }
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  check(Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-5, path + ".rotation", "единичный кватернион", n.rotation);
  const [a, b, c] = n.scale ?? [1, 1, 1];
  return [
    a * (1 - 2 * y * y - 2 * z * z),
    a * (2 * (x * y + z * w)),
    a * (2 * (x * z - y * w)),
    0,
    b * (2 * (x * y - z * w)),
    b * (1 - 2 * x * x - 2 * z * z),
    b * (2 * (y * z + x * w)),
    0,
    c * (2 * (x * z + y * w)),
    c * (2 * (y * z - x * w)),
    c * (1 - 2 * x * x - 2 * y * y),
    0,
    ...(n.translation ?? [0, 0, 0]),
    1,
  ];
}

export function sceneMetrics(doc: Document, data: Decoded, totals: number[], selection?: number) {
  const { nodes, scenes, meshes } = doc;
  const parents = new Set<number>();
  const matrices = nodes.map((n, i) => {
    if (n.mesh !== undefined) ref(meshes, n.mesh, "nodes." + i + ".mesh");
    for (const child of n.children) {
      const path = "nodes." + i + ".children";
      ref(nodes, child, path);
      check(!parents.has(child), path, "единственный родитель", child);
      parents.add(child);
    }
    const matrix = local(n, i);
    check(matrix.every(Number.isFinite), "nodes." + i, "конечная локальная матрица", matrix.map(String));
    return matrix;
  });
  const pending = nodes.map((_, i) => i).filter((i) => !parents.has(i));
  for (const i of pending) for (const child of nodes[i].children) pending.push(child);
  check(
    pending.length === nodes.length,
    "nodes",
    "лес без циклов",
    nodes.length - pending.length + " узлов вне деревьев",
  );
  for (const [i, s] of scenes.entries()) {
    const roots = new Set<number>();
    for (const root of s.nodes) {
      const path = "scenes." + i + ".nodes";
      ref(nodes, root, path);
      check(!parents.has(root) && !roots.has(root), path, "уникальный корень", root);
      roots.add(root);
    }
  }
  if (doc.scene !== undefined) ref(scenes, doc.scene, "scene");
  const scene = selection ?? doc.scene;
  if (scene === undefined)
    throw new GlbError("scene", "выбор в рецепте или GLB", undefined, "SCENE_REQUIRED");
  const roots = ref(scenes, scene, "scene").nodes;
  const queue = roots.map((i) => ({ i, world: matrices[i] }));
  const materials = new Set<number>();
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  let instances = 0,
    triangles = 0,
    calls = 0;
  for (const { i, world } of queue) {
    const node = nodes[i];
    check(world.every(Number.isFinite), "nodes." + i, "конечная мировая матрица", world.map(String));
    for (const child of node.children) queue.push({ i: child, world: multiply(world, matrices[child]) });
    if (node.mesh === undefined) continue;
    instances++;
    triangles += totals[node.mesh];
    check(Number.isSafeInteger(triangles), "scene_triangles", "точное число треугольников", triangles);
    for (const p of meshes[node.mesh].primitives) {
      calls++;
      if (p.material !== undefined) materials.add(p.material);
      const { data: d, count } = data[p.attributes.POSITION];
      const indices = p.indices === undefined ? null : data[p.indices].data;
      for (let k = 0; k < (indices?.length ?? count); k++) {
        const n = (indices?.[k] ?? k) * 3;
        for (let r = 0; r < 3; r++) {
          const x = world[r] * d[n] + world[r + 4] * d[n + 1] + world[r + 8] * d[n + 2] + world[r + 12];
          if (!Number.isFinite(x)) throw new GlbError("nodes." + i, "конечная координата", String(x));
          lo[r] = Math.min(lo[r], x);
          hi[r] = Math.max(hi[r], x);
        }
      }
    }
  }
  // Обе границы могут быть конечными при непредставимой разности.
  const dimensions = instances ? hi.map((max, i) => {
    const length = max - lo[i];
    check(Number.isFinite(length), "dimensions." + i, "конечный габарит", [lo[i], max]);
    return length;
  }) : null;
  return {
    scene,
    root: roots.length === 1 ? (nodes[roots[0]].name ?? null) : null,
    nodes: queue.length,
    mesh_nodes: instances,
    scene_materials: materials.size,
    scene_triangles: triangles,
    all_visible_one_pass: calls,
    measured_draw_calls: null,
    axes: "glTF XYZ, m",
    bounds: instances ? [lo, hi] : null,
    dimensions,
  };
}
