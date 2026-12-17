"use client";

import { useEffect, useState } from "react";
import { catalogIndex, type CatalogIndex } from "@assetlab/asset-schema/catalog";
import { Stand } from "./viewer/stand";
import Loading from "./loading";

export default function CatalogStatus() {
  const [index, setIndex] = useState<CatalogIndex>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "development") return;
    const controller = new AbortController();
    fetch("/catalog/index.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => setIndex(catalogIndex.parse(data)))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  if (process.env.NODE_ENV === "development") return <h1>Режим разработки</h1>;
  if (failed) throw new Error("Индекс недоступен");
  if (!index) return <Loading />;
  return (
    <>
      {index.assets.length ? <Stand items={index.assets} /> : <>
        <h1>Каталог пуст</h1>
        <p className="mt-5 text-lg">В этой сборке пока нет моделей.</p>
      </>}
      <p className="caption mt-12" title={index.buildId}>Сборка / {index.buildId.slice(0, 12)}</p>
    </>
  );
}
