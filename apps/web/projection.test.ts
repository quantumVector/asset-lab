import { expect, test } from "vitest";
import { Vector3 } from "three";
import { perspective } from "./app/viewer/projection";

const size = new Vector3(.9, .54, .6);

test("вертикальный FOV 30°, исходные поля и пропорции", () => {
  const { camera, fit } = perspective(size);
  for (const aspect of [.2, 1, 1.6, 3]) {
    const distance = fit(aspect);
    camera.position.setLength(distance);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    expect(camera.getEffectiveFOV()).toBeCloseTo(30);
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

for (const dimensions of [size, new Vector3(.1, 2, .3), new Vector3(3, .2, .1)]) {
  test("поворот без обрезки при 1× для " + dimensions.toArray(), () => {
    const { camera, fit } = perspective(dimensions);
    for (const aspect of [.35, 1, 2.4]) {
      const distance = fit(aspect);
      camera.updateProjectionMatrix();
      let limit = 0;
      for (const elevation of [-89, -35, -3, 0, 3, 35, 89]) for (let a = 0; a < 360; a += 5) {
        camera.position.setFromSphericalCoords(distance, (90 - elevation) * Math.PI / 180, a * Math.PI / 180);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) {
          const p = new Vector3(x, y, z).multiply(dimensions).project(camera);
          limit = Math.max(limit, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
        }
      }
      expect(limit).toBeLessThan(1);
    }
  });
}
