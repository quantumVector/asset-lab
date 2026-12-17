import { useRef } from "react";
import { createRoot, extend, useFrame } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei/core/OrthographicCamera";
import {
  AgXToneMapping, Box3, BufferGeometry, DirectionalLight, Group, Object3D, Material, Mesh, MeshStandardMaterial,
  OrthographicCamera as Camera, PlaneGeometry, PMREMGenerator, ShadowMaterial,
  Texture, Vector3, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { initial, type View } from "./model";
import { perspective } from "./projection";

extend({ OrthographicCamera: Camera, Group, DirectionalLight, Mesh, PlaneGeometry, ShadowMaterial });

function inventory(model: Group) {
  const geometry = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse(node => {
    if (!(node instanceof Mesh)) return;
    node.castShadow = node.receiveShadow = true;
    geometry.add(node.geometry);
    for (const material of [node.material].flat()) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    }
  });
  return {
    materials, textures,
    dispose() {
      geometry.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      textures.forEach(t => { t.dispose(); if (t.image instanceof ImageBitmap) t.image.close(); });
    },
  };
}

function environment(gl: WebGLRenderer) {
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(gl);
  try {
    return generator.fromScene(room, .04, .1, 100, { size: 128 });
  } finally {
    room.dispose();
    generator.dispose();
  }
}

type Session = {
  model: Group; resources: ReturnType<typeof inventory>; centre: Vector3; floorY: number; lightTarget: Object3D; diameter: number;
  perspective: ReturnType<typeof perspective>;
  view: View; fit: [number, number]; signal: AbortSignal; ready: () => void; fail: () => void;
};

function Studio({ session }: { session: Session }) {
  const camera = useRef<Camera>(null);
  const floor = useRef<Mesh>(null);
  const first = useRef(true);
  const { diameter: d, centre, model, fit } = session;
  useFrame(({ gl, scene, size }) => {
    const eye = session.perspective?.camera ?? camera.current;
    if (!eye || session.signal.aborted) return;
    try {
      const { azimuth, elevation, zoom, wire } = session.view;
      const radians = Math.PI / 180;
      const distance = session.perspective?.fit(size.width / size.height) ?? 3 * d;
      eye.position.setFromSphericalCoords(distance, (90 - elevation) * radians, azimuth * radians).add(centre);
      eye.lookAt(centre);
      eye.zoom = session.perspective ? zoom : .8 * Math.min(size.width / fit[0], size.height / fit[1]) * zoom;
      eye.updateProjectionMatrix();
      for (const m of session.resources.materials) {
        if (m instanceof MeshStandardMaterial) m.wireframe = wire;
      }
      if (floor.current) floor.current.visible = elevation > 2 && !wire;
      gl.render(scene, eye);
      if (gl.getContext().isContextLost()) return;
      const { render, memory } = gl.info;
      gl.domElement.dispatchEvent(new CustomEvent("assetlab-frame", { bubbles: true, detail: {
        ...session.view, ...memory, calls: render.calls, triangles: render.triangles,
        fov: session.perspective?.camera.fov ?? null, distance, dpr: gl.getPixelRatio(),
        pixelsPerUnit: size.height * eye.projectionMatrix.elements[5] / (session.perspective ? 2 * distance : 2),
      }}));
      if (first.current) {
        first.current = false;
        session.ready();
      }
    } catch { session.fail(); }
  }, 1);
  return <>
    {!session.perspective && <OrthographicCamera ref={camera} manual near={d * .01} far={d * 10} />}
    <directionalLight target={session.lightTarget}
      position={[centre.x - .27 * d, centre.y + 1.1 * d, centre.z + .39 * d]} intensity={1.95} castShadow
      shadow-mapSize={[1024, 1024]} shadow-radius={10} shadow-normalBias={.001 * d}
      shadow-camera-left={-d} shadow-camera-right={d} shadow-camera-top={d} shadow-camera-bottom={-d}
      shadow-camera-near={.001} shadow-camera-far={d * 3} />
    <directionalLight position={[-.35, .08, -1]} intensity={.65} />
    <primitive object={model} dispose={null} />
    <mesh ref={floor} position={[centre.x, session.floorY, centre.z]}
      rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[4 * d, 4 * d]} />
      <shadowMaterial transparent opacity={.16} />
    </mesh>
  </>;
}

export async function mount(canvas: HTMLCanvasElement, buffer: ArrayBuffer, signal: AbortSignal,
  ready: () => void, fail: () => void) {
  const { scene: model } = await new GLTFLoader().parseAsync(buffer, "");
  const resources = inventory(model);
  if (signal.aborted) { resources.dispose(); return; }
  const root = createRoot(canvas);
  const observer = new ResizeObserver(() => resize());
  signal.addEventListener("abort", () => {
    observer.disconnect();
    root.unmount();
    resources.dispose();
  }, { once: true });

  const bounds = new Box3().setFromObject(model, true);
  const centre = bounds.getCenter(new Vector3());
  const dimensions = bounds.getSize(new Vector3());
  const { x, y, z } = dimensions;
  const diameter = Math.hypot(x, y, z);
  if (!diameter || !Number.isFinite(diameter)) throw new Error("bounds");
  const a = initial.azimuth * Math.PI / 180, e = initial.elevation * Math.PI / 180;
  const lightTarget = new Object3D();
  lightTarget.position.copy(centre);
  lightTarget.updateMatrixWorld();
  const session: Session = {
    model, centre, diameter, resources, lightTarget, floorY: bounds.min.y, view: initial, signal, ready, fail,
    perspective: perspective(new URLSearchParams(location.search).get("fov"), dimensions),
    fit: [x * Math.cos(a) + z * Math.sin(a),
      y * Math.cos(e) + (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(e)],
  };
  const size = () => ({ width: canvas.clientWidth, height: canvas.clientHeight, top: 0, left: 0 });
  await root.configure({
    size: size(), dpr: [1, 2], frameloop: "demand", flat: true, shadows: "percentage",
    gl: { alpha: true, antialias: true },
  });
  signal.throwIfAborted();
  const store = root.render(<Studio session={session} />);
  const { scene, gl, invalidate, setSize } = store.getState();
  const target = environment(gl);
  signal.addEventListener("abort", () => target.dispose(), { once: true });
  scene.environment = target.texture;
  gl.toneMapping = AgXToneMapping;
  gl.toneMappingExposure = .55;
  scene.environmentIntensity = .58;
  // У статической модели свет и окклюдеры при вращении камеры не меняются.
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
  for (const t of resources.textures) t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  function resize() {
    const { width, height } = size();
    if (width && height && !signal.aborted) setSize(width, height);
  }
  observer.observe(canvas);
  return (view: View) => { session.view = view; invalidate(); };
}
