"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AssetViewer } from "./asset-viewer";
import { Icon } from "./icons";
import { labels, type Language } from "./labels";
import type { Asset } from "./model";

export function Stand({ items }: { items: Asset[] }) {
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [lang, setLang] = useState<Language>("ru");
  const [mode, setMode] = useState("light");
  const heading = useRef<HTMLHeadingElement>(null);
  const t = labels[lang];
  useEffect(() => {
    setMode(document.documentElement.dataset.mode ?? "light");
    let preferred;
    try { preferred = localStorage.getItem("assetlab-lang"); } catch { /* только память */ }
    setLang(preferred === "ru" || preferred === "en" ? preferred : /^en\b/i.test(navigator.language) ? "en" : "ru");
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = "AssetLab — " + t.title;
    document.querySelector(".skip")!.textContent = t.skip;
  }, [lang, t]);
  function select(key: "mode" | "lang", value: string) {
    try { localStorage.setItem("assetlab-" + key, value); } catch { /* только память */ }
    if (key === "mode") {
      setMode(value);
      document.documentElement.dataset.mode = value;
    } else setLang(value === "ru" ? "ru" : "en");
  }
  return <>
    <div className="preferences">
      <div role="group" aria-label={t.language}>
        {(["ru", "en"] as const).map(l => <button key={l} aria-pressed={lang === l}
          onClick={() => select("lang", l)}>{l.toUpperCase()}</button>)}
      </div>
      <div role="group" aria-label={t.theme}>
        {(["light", "dark"] as const).map(m => <button key={m} aria-pressed={mode === m}
          onClick={() => select("mode", m)} title={t[m]} aria-label={t[m]}><Icon name={m} /></button>)}
      </div>
    </div>
    <h1 ref={heading} tabIndex={-1}>{t.title}</h1>
    <button className="action launcher" aria-haspopup="dialog" onClick={event => {
      event.currentTarget.focus({ preventScroll: true });
      setOpen(true);
    }}>
      {!missing &&
        /* eslint-disable-next-line @next/next/no-img-element -- снимок из того же каталога, что и в диалоге */
        <img src={items[0].preview} alt="" onError={() => setMissing(true)} />}
      <span><Icon name="cube" />{t.open} · {items[0].title}</span>
    </button>
    {open && <AssetViewer items={items} start={0} lang={lang} fallback={heading} onClose={close} />}
  </>;
}
