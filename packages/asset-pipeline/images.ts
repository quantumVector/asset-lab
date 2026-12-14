import { createHash } from "node:crypto";
import { PNG } from "pngjs";
import { ref, GlbError, type Document } from "./container.ts";

export const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export function pixels(b: Buffer, path: string) {
  try {
    const { width, height, data } = PNG.sync.read(b, { checkCRC: true });
    return { width, height, data };
  } catch {
    throw new GlbError(path, "PNG с корректным CRC", "ошибка декодирования");
  }
}
export function rgbHash(data: Buffer) {
  const rgb = Buffer.alloc((data.length / 4) * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    rgb[j++] = data[i];
    rgb[j++] = data[i + 1];
    rgb[j++] = data[i + 2];
  }
  return sha(rgb);
}

export function resources(doc: Document, bin: Buffer) {
  const { materials, textures, samplers } = doc;
  for (const [i, t] of textures.entries()) {
    ref(doc.images, t.source, "textures." + i + ".source");
    if (t.sampler !== undefined) ref(samplers, t.sampler, "textures." + i + ".sampler");
  }
  const channels = materials.map((m, i) => {
    const uv = new Set<number>();
    for (const slot of [
      m.normalTexture,
      m.occlusionTexture,
      m.emissiveTexture,
      m.pbrMetallicRoughness?.baseColorTexture,
      m.pbrMetallicRoughness?.metallicRoughnessTexture,
    ]) {
      if (!slot) continue;
      ref(textures, slot.index, "materials." + i + ".texture");
      uv.add(slot.texCoord ?? 0);
    }
    return uv;
  });
  const views = new Set<number>();
  let texels = 0,
    mip = 0,
    pngBytes = 0;
  const images = doc.images.map((im, i) => {
    const path = "images." + i;
    const v = ref(doc.bufferViews, im.bufferView, path + ".bufferView");
    const bytes = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    if (im.mimeType !== "image/png") throw new GlbError(path, "PNG", im.mimeType, "UNSUPPORTED");
    const { width, height, data } = pixels(bytes, path);
    texels += width * height;
    let w = width,
      h = height;
    while (true) {
      mip += w * h;
      if (w === 1 && h === 1) break;
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    if (!views.has(im.bufferView)) pngBytes += bytes.length;
    views.add(im.bufferView);
    return {
      name: im.name,
      size: [width, height],
      bytes: bytes.length,
      sha256: sha(bytes),
      rgb8_sha256: rgbHash(data),
    };
  });
  const geometry = doc.bufferViews.reduce((n, v, i) => n + (views.has(i) ? 0 : v.byteLength), 0);
  return {
    channels,
    stats: {
      images,
      materials,
      textures: textures.length,
      samplers,
      texels,
      mip_texels: mip,
      estimate_bytes: { RGB8: 3 * texels, RGBA8: 4 * texels, RGB8_mips: 3 * mip, RGBA8_mips: 4 * mip },
      geometry_bytes: geometry,
      png_bytes: pngBytes,
      pad_bytes: bin.length - geometry - pngBytes,
    },
  };
}
