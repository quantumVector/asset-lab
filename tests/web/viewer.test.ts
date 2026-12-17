import { expect, test, vi } from "vitest";
import { adjust, initial, verified, type Asset } from "../../apps/web/app/viewer/model.ts";
import { labels, triangles } from "../../apps/web/app/viewer/labels.ts";

test("границы камеры и обратимость шага", () => {
  expect(adjust(initial, 10, 100, 4)).toEqual({ ...initial, azimuth: 42, elevation: 89, zoom: 3.6 });
  expect(adjust(initial, -10, -200, .1)).toEqual({ ...initial, azimuth: 22, elevation: -89, zoom: .35 });
  expect(adjust(adjust(initial, 0, 0, 1.18), 0, 0, 1 / 1.18).zoom).toBeCloseTo(1);
});

test("полнота словарей и склонение", () => {
  expect(Object.keys(labels.ru).sort()).toEqual(Object.keys(labels.en).sort());
  for (const t of Object.values(labels)) expect(Object.values(t).every(v => v.trim())).toBe(true);
  expect([0, 1, 2, 5, 11, 21, 22].map(n => triangles(n, "ru").split(" ")[1])).toEqual([
    "треугольников", "треугольник", "треугольника", "треугольников", "треугольников", "треугольник", "треугольника",
  ]);
  expect(triangles(0, "en")).toBe("0 triangles");
  expect(triangles(1, "en")).toBe("1 triangle");
});

test("заранее известный SHA-256 abc, подмена пути, размера и ответа", async () => {
  const item = { glb: "/catalog/test/v001/test.glb", id: "test", version: "v001", bytes: 3,
    glbSha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" } as Asset;
  const signal = new AbortController().signal;
  const fetch = vi.fn(async () => new Response("abc"));
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(verified({ ...item, version: "v002" }, signal)).rejects.toThrow("version");
    expect(fetch).not.toHaveBeenCalled();
    expect(new TextDecoder().decode(await verified(item, signal))).toBe("abc");
    await expect(verified({ ...item, bytes: 2 }, signal)).rejects.toThrow("identity");
    fetch.mockResolvedValueOnce(new Response("abd"));
    await expect(verified(item, signal)).rejects.toThrow("identity");
  } finally { vi.unstubAllGlobals(); }
});
