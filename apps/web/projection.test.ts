import { expect, test } from "vitest";
import { Vector3 } from "three";
import { perspective } from "./app/viewer/projection";

const size = new Vector3(.9, .54, .6);

test("ортография остаётся исходной, произвольные FOV не применяются", () => {
  for (const value of [null, "", "0", "-20", "60", "NaN"]) expect(perspective(value, size)).toBeUndefined();
});

for (const fov of [20, 30, 40]) test("вписывание и перспектива " + fov, () => {
  const { camera, fit } = perspective(String(fov), size)!;
  for (const aspect of [.2, 1, 1.6, 3]) {
    const distance = fit(aspect);
    camera.position.setLength(distance);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    expect(camera.getEffectiveFOV()).toBeCloseTo(fov);
    expect(camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0]).toBeCloseTo(aspect);
    let limit = 0;
    for (const x of [-.45, .45]) for (const y of [-.27, .27]) for (const z of [-.3, .3]) {
      const p = new Vector3(x, y, z).project(camera);
      expect(Math.abs(p.z)).toBeLessThan(1);
      limit = Math.max(limit, Math.abs(p.x), Math.abs(p.y));
    }
    expect(limit).toBeCloseTo(.8);
    const width = (z: number) => new Vector3(.1, 0, z).applyQuaternion(camera.quaternion).project(camera).x;
    expect(width(.25)).toBeGreaterThan(width(-.25));
  }
});
