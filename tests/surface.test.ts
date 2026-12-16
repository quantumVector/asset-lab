import test from "node:test";
import assert from "node:assert/strict";
import { surface } from "../packages/asset-schema/surface.ts";

// Независимый перебор только для малых графов. Контур начинается с
// минимальной вершины, из двух обходов оставляем один. Бит — ребро.
function contours(n: number) {
  const faces: { mask: number; triangles: number }[] = [];
  function extend(path: number[]) {
    if (path.length >= 3 && path[1] < path.at(-1)!) {
      let mask = 0;
      for (const [i, u] of path.entries()) {
        const v = path[(i + 1) % path.length];
        mask |= 1 << (n * Math.min(u, v) + Math.max(u, v));
      }
      faces.push({ mask, triangles: path.length - 2 });
    }
    for (let v = path[0] + 1; v < n; v++) if (!path.includes(v)) extend([...path, v]);
  }
  for (let v = 0; v < n; v++) extend([v]);
  return faces;
}

function smallMeshes() {
  const rows = new Set<string>();
  for (let n = 3; n <= 5; n++) {
    const faces = contours(n);
    function visit(start: number, used: number, twice: number, f: number, t: number) {
      const vertices = new Set<number>();
      let e = 0;
      for (let i = 0; i < n * n; i++) {
        if (used & (1 << i)) {
          vertices.add(Math.floor(i / n));
          vertices.add(i % n);
          e++;
        }
      }
      if (vertices.size === n) rows.add([n, e, f, t].join());
      for (let i = start; i < faces.length; i++) {
        const { mask, triangles } = faces[i];
        if (!(mask & twice)) visit(i + 1, used | mask, twice | (mask & used), f + 1, t + triangles);
      }
    }
    visit(0, 0, 0, 0, 0);
  }
  return Array.from(rows, (s) => s.split(",").map(Number));
}

test("R005-04: суммы реальных контуров и невозможные комбинации малых деталей", () => {
  const meshes = smallMeshes();
  assert.equal(meshes.length, 64);
  let sums = new Set(["0,0,0,0"]);
  for (let k = 1; k <= 4; k++) {
    const next = new Set<string>();
    for (const sum of sums) {
      const base = sum.split(",").map(Number);
      for (const mesh of meshes) next.add(mesh.map((x, i) => x + base[i]).join());
    }
    sums = next;
    for (const row of sums) assert(surface(row.split(",").map(Number), k), row + " K=" + k);

    // До 3K+2 вершин каждая деталь имеет ≤5 вершин. Только здесь
    // отсутствие в полном переборе доказывает невозможность суммы.
    for (let v = 3*k; v <= 3*k+2; v++)
      for (let e = v; e <= v+5; e++)
        for (let f = k; f <= k+7; f++)
          for (let t = f; t <= f+10; t++) {
            const row = [v, e, f, t];
            if (!sums.has(row.join())) assert(!surface(row, k), row.join() + " K=" + k);
          }
  }
});

test("R005-04: большие контуры и точность производных целых", () => {
  const n = Number.MAX_SAFE_INTEGER;
  assert(surface([n, n, 1, n - 2], 1));
  assert(surface([n, n, 3, n - 6], 2));
  assert(!surface([n, n, 3, n - 5], 2));
  assert(!surface([n + 1, n + 1, 1, n - 1], 1));
});
