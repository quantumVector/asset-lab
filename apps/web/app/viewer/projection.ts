import { PerspectiveCamera, Vector3 } from "three";
import { initial } from "./model";

// Только варианты сравнения. По умолчанию действует ортографический эталон.
export function perspective(value: string | null, size: Vector3) {
  if (value !== "20" && value !== "30" && value !== "40") return;
  const camera = new PerspectiveCamera(Number(value));
  const tangent = Math.tan(camera.fov * Math.PI / 360);
  const diameter = size.length();
  camera.near = diameter * .01;
  camera.position.setFromSphericalCoords(1, (90 - initial.elevation) * Math.PI / 180, initial.azimuth * Math.PI / 180);
  camera.lookAt(0, 0, 0);
  const inverse = camera.quaternion.clone().invert();
  const corners: Vector3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    corners.push(new Vector3(x, y, z).multiply(size).multiplyScalar(.5).applyQuaternion(inverse));
  }
  // Вписываем исходный вид с полями 10%. При вращении дистанция остаётся постоянной.
  function fit(aspect: number) {
    camera.aspect = aspect;
    let distance = .51 * diameter;
    for (const { x, y, z } of corners) {
      distance = Math.max(distance, z + Math.max(Math.abs(x) / aspect, Math.abs(y)) / (.8 * tangent));
    }
    camera.far = distance + diameter;
    return distance;
  }
  return { camera, fit };
}
