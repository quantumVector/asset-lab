"use client";

import { useEffect, useState } from "react";
import { labels, type Language } from "../viewer/labels";
import { Icon } from "../viewer/icons";

export function usePreferences() {
  const [lang, setLang] = useState<Language>("ru");
  const [mode, setMode] = useState("light");
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    setMode(root.dataset.mode ?? "light");
    setLang(root.lang === "en" ? "en" : "ru");
    setDemo(!!document.querySelector('meta[name="assetlab-demo"]'));
  }, []);
  const t = labels[lang];
  useEffect(() => {
    document.title = "AssetLab — " + t.title;
  }, [t]);

  function select(key: "mode" | "lang", value: string) {
    try { localStorage.setItem("assetlab-" + key, value); } catch { /* до перезагрузки */ }
    if (key === "mode") {
      setMode(value);
      document.documentElement.dataset.mode = value;
    } else {
      setLang(value === "ru" ? "ru" : "en");
      document.documentElement.lang = value;
    }
  }
  const controls = <div key="preferences" className="preferences">
    <div role="group" aria-label={t.language}>
      {(["ru", "en"] as const).map(l => <button key={l} aria-pressed={lang === l}
        onClick={() => select("lang", l)}>{l.toUpperCase()}</button>)}
    </div>
    <div role="group" aria-label={t.theme}>
      {(["light", "dark"] as const).map(m => <button key={m} aria-pressed={mode === m}
        onClick={() => select("mode", m)} title={t[m]} aria-label={t[m]}><Icon name={m} /></button>)}
    </div>
  </div>;
  return { lang, t, controls, demo };
}
