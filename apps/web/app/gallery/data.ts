import { useEffect, useState } from "react";
import { assetKey, catalogIndex, checkTranslations } from "@assetlab/asset-schema/catalog";
import { prepare, type Gallery } from "./search";

async function read(file: string, signal: AbortSignal) {
  const response = await fetch("/catalog/" + file + ".json", { signal, redirect: "error" });
  if (!response.ok) throw new Error(file);
  return response.json();
}

async function load(signal: AbortSignal) {
  if (process.env.NODE_ENV === "development") return prepare({ buildId: "", assets: [] });
  const resource = read("translations", signal).catch(() => null);
  const index = catalogIndex.parse(await read("index", signal));
  if (new Set(index.assets.map(assetKey)).size !== index.assets.length) throw new Error("duplicate");
  let translations;
  try { translations = checkTranslations(index, await resource); }
  catch { /* Предупреждение в каталоге и диалоге, текст только из индекса. */ }
  return prepare(index, translations);
}

export function useGallery() {
  const [data, setData] = useState<Gallery>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);
  return { data, failed, retry() { setFailed(false); setAttempt(n => n + 1); } };
}
