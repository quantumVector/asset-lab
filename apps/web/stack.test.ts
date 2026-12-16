import { expect, test } from "vitest";
import { REVISION, Vector3 } from "three";
import { Canvas, extend } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { version } from "react";
import { version as dom } from "react-dom";

test("единый стек React, Three, Fiber и Drei загружается без сцены", () => {
  expect(version).toBe(dom);
  expect(REVISION).toBe("187");
  expect(new Vector3(3, 4, 0).length()).toBe(5);
  expect(extend).toBeTypeOf("function");
  expect(Canvas).toBeDefined();
  expect(OrbitControls).toBeDefined();
});
