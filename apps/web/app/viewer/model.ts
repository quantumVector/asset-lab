import type { CatalogIndex, ProductionModel } from "@assetlab/asset-schema/catalog";

export type Asset = CatalogIndex["assets"][number] & { productionModels?: ProductionModel[] };
export type View = { azimuth: number; elevation: number; zoom: number; wire: boolean };
export const initial: View = { azimuth: 32, elevation: 22, zoom: 1, wire: false };

export function adjust(view: View, horizontal = 0, vertical = 0, scale = 1): View {
  return {
    ...view,
    azimuth: (view.azimuth + horizontal) % 360,
    elevation: Math.min(89, Math.max(-89, view.elevation + vertical)),
    zoom: Math.min(3.6, Math.max(.35, view.zoom * scale)),
  };
}

// Одна запись на подтверждённые байты. Декодированная сцена никогда не кэшируется.
let last: { key: string; buffer: ArrayBuffer } | undefined;

export async function verified(asset: Asset, signal: AbortSignal) {
  const path = `/catalog/${asset.id}/${asset.version}/${asset.id}.glb`;
  if (asset.glb !== path) throw new Error("version");
  const key = [path, asset.assetSha256, asset.glbSha256, asset.bytes].join(":");
  if (last?.key === key) return last.buffer;
  const response = await fetch(path, { signal, redirect: "error" });
  if (!response.ok) throw new Error("network");
  const buffer = await response.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  const hex = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
  signal.throwIfAborted();
  if (hex !== asset.glbSha256 || buffer.byteLength !== asset.bytes) throw new Error("identity");
  return buffer;
}

export function remember(asset: Asset, buffer: ArrayBuffer) {
  last = { key: [asset.glb, asset.assetSha256, asset.glbSha256, asset.bytes].join(":"), buffer };
}
