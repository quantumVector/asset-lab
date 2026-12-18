// Локальные тестовые формы. Из одних треугольников получаем статический PNG и GLB.
import { PNG } from "pngjs";

type Point = [number, number, number];
type Face = { points: Point[]; color: number[] };
export type Mesh = Face[];

export function primitives(mesh: Mesh) {
  function quad(hex: number, a: Point, b: Point, c: Point, d: Point) {
    const color = [hex >> 16, hex >> 8 & 255, hex & 255];
    mesh.push({ points: [a,b,c], color }, { points: [a,c,d], color });
  }
  function box(hex: number, x: number, y: number, z: number, w: number, h: number, depth: number) {
    const p = Array.from({ length: 8 }, (_, i): Point => [
      x + (i & 1 ? w : -w)/2, y + (i & 2 ? h : -h)/2, z + (i & 4 ? depth : -depth)/2,
    ]);
    for (const [a,b,c,d] of [[4,5,7,6],[1,0,2,3],[0,4,6,2],[5,1,3,7],[6,7,3,2],[0,1,5,4]]) {
      quad(hex, p[a], p[b], p[c], p[d]);
    }
  }
  // Пары высота/радиус от основания к вершине.
  function turn(hex: number, profile: number[], sides = 16, x = 0, z = 0) {
    const ring = (i: number, j: number): Point => {
      const angle = 2 * Math.PI * i / sides;
      return [x + profile[j+1]*Math.sin(angle), profile[j], z + profile[j+1]*Math.cos(angle)];
    };
    for (let i = 0; i < sides; i++) {
      for (let j = 0; j < profile.length - 2; j += 2) {
        quad(hex, ring(i,j), ring(i+1,j), ring(i+1,j+2), ring(i,j+2));
      }
      const top = profile.length - 2;
      const color = [hex >> 16, hex >> 8 & 255, hex & 255];
      mesh.push({ color, points: [[x,profile[0],z], ring(i+1,0), ring(i,0)] },
        { color, points: [[x,profile[top],z], ring(i,top), ring(i+1,top)] });
    }
  }
  return { box, turn };
}

export function glb(mesh: Mesh) {
  const xyz = mesh.flatMap(face => face.points);
  const positions = Buffer.from(new Float32Array(xyz.flat()).buffer);
  const colors = Buffer.from(new Float32Array(mesh.flatMap(({color}) =>
    Array(3).fill(color.map(c => (c / 255) ** 2.2)).flat())).buffer);
  const binary = Buffer.concat([positions, colors]);
  const vector = { componentType: 5126, type: "VEC3", count: xyz.length };
  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0", generator: "AssetLab Demo" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: .75 } }],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [0, 1].map(i => ({ buffer: 0, byteOffset: i * positions.length, byteLength: positions.length })),
    accessors: [{ ...vector, bufferView: 0,
      min: [0,1,2].map(i => Math.fround(Math.min(...xyz.map(p => p[i])))),
      max: [0,1,2].map(i => Math.fround(Math.max(...xyz.map(p => p[i])))),
    }, { ...vector, bufferView: 1 }],
  }));
  const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const header = Buffer.from(new Uint32Array([0x46546c67, 2, 28 + padded.length + binary.length,
    padded.length, 0x4e4f534a]).buffer);
  return Buffer.concat([header, padded, Buffer.from(new Uint32Array([binary.length, 0x004e4942]).buffer), binary]);
}

// Ортографическая проекция и буфер глубины. Никаких браузерных контекстов в сетке.
export function png(mesh: Mesh) {
  const width = 512, height = 400;
  const image = new PNG({ width, height });
  const depth = new Float32Array(width * height).fill(-Infinity);
  const projected = mesh.map(({ points, color }) => ({
    color, points: points.map(([x,y,z]) => {
      const d = .47*x + .883*z;
      return [.883*x - .47*z, .34*d - .94*y, .94*d + .34*y];
    }),
  }));
  const points = projected.flatMap(f => f.points);
  const bounds = [0,1].map(i => {
    const coords = points.map(p => p[i]);
    const low = Math.min(...coords), high = Math.max(...coords);
    return { center: (low + high)/2, span: high - low };
  });
  const scale = .78 * Math.min(width/bounds[0].span, height/bounds[1].span);
  for (const face of projected) {
    const [a,b,c] = face.points.map(([x,y,z]) =>
      [width/2 + scale*(x-bounds[0].center), height/2 + scale*(y-bounds[1].center), z*scale]);
    const u = b.map((n,i) => n-a[i]), v = c.map((n,i) => n-a[i]);
    const area = u[0]*v[1] - v[0]*u[1];
    if (area >= 0) continue;
    const nx = u[2]*v[1]-u[1]*v[2], ny = u[0]*v[2]-u[2]*v[0];
    const light = .64 + .54*Math.max(0, (-.45*nx-.76*ny-.47*area)/Math.hypot(nx,ny,area));
    const rgb = face.color.map(n => Math.min(255, Math.round(n*light)));
    for (let y = Math.ceil(Math.min(a[1],b[1],c[1])); y <= Math.max(a[1],b[1],c[1]); y++) {
      for (let x = Math.ceil(Math.min(a[0],b[0],c[0])); x <= Math.max(a[0],b[0],c[0]); x++) {
        const s = ((x-a[0])*v[1]-(y-a[1])*v[0])/area;
        const t = (u[0]*(y-a[1])-u[1]*(x-a[0]))/area;
        const z = a[2]+s*u[2]+t*v[2], i = y*width+x;
        if (s < -1e-6 || t < -1e-6 || s+t > 1.000001 || depth[i] >= z) continue;
        depth[i] = z;
        image.data.set(rgb, i*4);
        image.data[i*4+3] = 255;
      }
    }
  }
  return PNG.sync.write(image);
}
