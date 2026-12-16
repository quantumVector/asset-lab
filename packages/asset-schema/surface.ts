// Необходимые условия для суммы по K непустым экземплярам. Каждый контур
// простой и уникальный, без свободных рёбер и вершин. Смежность проверяет Blender.
const pairs = (n: bigint) => n * (n - 1n) / 2n;
const min = (a: bigint, b: bigint) => a < b ? a : b;
const positivePart = (n: bigint) => n > 0n ? n : 0n;

export function surface(values: number[], objects: number) {
  if (values.length !== 4 || !values.every(Number.isSafeInteger) || !Number.isSafeInteger(objects)) return false;
  const [v, e, f, t] = values.map(BigInt);
  const k = BigInt(objects);
  const excess = e - v;
  const extra = t - f; // сумма (n−3) по граням
  const corners = t + 2n * f;
  const shared = corners - e;
  const boundary = e - shared;
  if (k < 1n || v < 3n * k || f < k || extra < 0n || excess < 0n ||
      shared < 0n || boundary < 0n || (boundary > 0n && boundary < 3n)) return false;
  if (f === k) return v === corners && e === corners;
  if (shared > 0n && excess === 0n) return false;

  // Граница — объединение циклов. Замкнутому экземпляру нужны хотя бы
  // три разных контура, четыре вершины и пять общих рёбер. Только из
  // треугольников — четыре грани, шесть рёбер и E−V ≥ 2.
  const openLimit = boundary / 3n;
  const closed = positivePart(k - openLimit);
  const triangular = positivePart(closed - extra);
  if (f < k + 2n * closed + triangular || excess < closed + triangular ||
      v < 3n * k + closed || shared < 5n * closed + triangular) return false;

  // После вычета C замкнутых деталей граница остаётся в K−C графах.
  // Степени чётные. При нечётном максимуме вершин дополнение до
  // полного графа также чётно и не может состоять из 1 или 2 рёбер.
  const remaining = k - closed;
  if (remaining > 0n) {
    const m = v - 4n * closed - 3n * (remaining - 1n);
    const capacity = m * ((m - 1n) / 2n) + 3n * (remaining - 1n);
    const gap = capacity - boundary;
    if (gap < 0n || (m % 2n === 1n && gap > 0n && gap < 3n)) return false;
  }

  // Резервируем по три вершины для остальных деталей и ещё по одной
  // для неизбежно замкнутых. Сумма пар максимальна при концентрации
  // всех оставшихся вершин в одной детали.
  const largeParts = closed + (boundary > 3n * remaining ? 1n : 0n);
  const reserved = positivePart(largeParts - 1n);
  const largest = v - 3n * (k - 1n) - reserved;
  if (corners > v + (f - k) * largest || e > pairs(largest) + 3n * (k - 1n + reserved)) return false;

  // В группе граней, связанной по рёбрам, ранг контуров над GF(2)
  // равен F (открытая) или F−1 (замкнутая) и не больше E−V+1.
  // Число замкнутых групп ограничено бюджетами общих рёбер и E−V.
  const byEdges = min(shared / 5n, (shared + extra) / 6n);
  const byExcess = min(excess, (excess + extra) / 2n);
  if (f > excess + openLimit + 2n * min(byEdges, byExcess)) return false;

  // Повторное общее ребро у пары граней и внутренняя вершина степени 2
  // требуют нетреугольной грани. На n-угольник приходится ≤ n−2 каждого.
  const facePairs = pairs(f - k + 1n);
  if (shared > facePairs + 2n * extra || v > 2n * excess + boundary + 2n * extra) return false;
  if (extra === 0n) {
    // Разные треугольники без общего ребра делят максимум одну вершину.
    // У обоих концов каждого общего ребра степень не меньше трёх.
    if (corners - v > facePairs + shared || shared > pairs(2n * excess)) return false;
  }
  return true;
}
