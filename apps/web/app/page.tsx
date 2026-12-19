"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AssetViewer } from "./viewer/asset-viewer";
import { Icon } from "./viewer/icons";
import { numbers, quantity } from "./viewer/labels";
import { Cards } from "./gallery/cards";
import { useGallery } from "./gallery/data";
import { usePreferences } from "./gallery/preferences";
import { pageSize, results, type Order } from "./gallery/search";
import "./gallery.css";

// Порядок DOM следует тем же условиям CSS, включая перенос при увеличении текста.
function useReadingOrder() {
  const bar = useRef<HTMLDivElement>(null);
  const [preferencesFirst, setPreferencesFirst] = useState(false);
  const [sortFirst, setSortFirst] = useState(false);
  useLayoutEffect(() => {
    const element = bar.current!;
    const read = () => {
      const style = getComputedStyle(element);
      setPreferencesFirst(style.getPropertyValue("--preferences-first").trim() === "1");
      setSortFirst(style.getPropertyValue("--sort-first").trim() === "1");
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { bar, preferencesFirst, sortFirst };
}

export default function Home() {
  const { bar, preferencesFirst, sortFirst } = useReadingOrder();
  const { lang, t, controls, demo } = usePreferences();
  const { data, failed, retry } = useGallery();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [order, setOrder] = useState<Order>("default");
  const [limit, setLimit] = useState(pageSize);
  const [start, open] = useState<number>();
  const close = useCallback(() => open(undefined), []);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const timer = useRef<number>(undefined);
  const composing = useRef(false);

  const items = useMemo(() => data ? results(data, lang, query, category, order) : [],
    [data, lang, query, category, order]);

  function submit(value: string) {
    clearTimeout(timer.current);
    setQuery(value);
    setLimit(pageSize);
  }
  function edit(value: string) {
    setInput(value);
    clearTimeout(timer.current);
    if (!composing.current) timer.current = window.setTimeout(() => submit(value), 150);
  }
  function clear() {
    setInput("");
    submit("");
    search.current?.focus();
  }
  function choose(key: string) {
    setCategory(key);
    setLimit(pageSize);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key !== "/" || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing ||
          document.querySelector("dialog[open]") ||
          (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]"))) return;
      e.preventDefault();
      search.current?.focus();
    }
    document.addEventListener("keydown", shortcut);
    return () => {
      document.removeEventListener("keydown", shortcut);
      clearTimeout(timer.current);
    };
  }, []);

  const sort = <label key="sort" className="picker sort">
    <span aria-hidden="true">{t[order]}</span>
    <select aria-label={t.sort} value={order} onChange={e => {
      setOrder(e.target.value as Order);
      setLimit(pageSize);
    }}>
      {(["default", "name", "count"] as const).map(key => <option key={key} value={key}>{t[key]}</option>)}
    </select>
  </label>;

  return <>
    <a href="#main" className="skip">{t.skip}</a>
    <header>
      <div ref={bar} className="bar">
        <Link href="/" className="brand"><Icon name="cube" />AssetLab{demo && <small>{t.demo}</small>}</Link>
        {preferencesFirst && controls}
        <div className="search" role="search">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.75" strokeLinecap="round"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
          <input ref={search} type="search" aria-label={t.search} aria-keyshortcuts="/" placeholder={t.search}
            value={input} onChange={e => edit(e.currentTarget.value)}
            onCompositionStart={() => { composing.current = true; clearTimeout(timer.current); }}
            onCompositionEnd={e => { composing.current = false; edit(e.currentTarget.value); }}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && !composing.current) submit(input);
            }} />
          {input ? <button title={t.clear} aria-label={t.clear} onClick={clear}><Icon name="close" /></button>
            : <kbd aria-hidden="true">/</kbd>}
        </div>
        {!preferencesFirst && controls}
      </div>
    </header>
    <main id="main" tabIndex={-1}>
      <div className="toolbar">
        <div className="heading">
          <h1 ref={heading} tabIndex={-1}>{t.title}</h1>
          <span role="status" aria-live="polite" aria-atomic="true" className="total">
            {data && <><span aria-hidden="true">{numbers[lang].format(items.length)}</span>
              <span className="sr-only">{quantity(items.length, lang, "models")}</span></>}
          </span>
        </div>
        {data && data.rows.length > 0 && <>
          {sortFirst && sort}
          <div className="categories" role="group" aria-label={t.category}>
            <button aria-pressed={!category} onClick={() => choose("")}>{t.all}</button>
            {data.keys.length <= 6 ? data.keys.map(key => <button key={key} aria-pressed={category === key}
              onClick={() => choose(key)}>{data.categories.get(key)?.[lang] ?? key}</button>) :
              <label className="picker">
                <span aria-hidden="true">{data.categories.get(category)?.[lang] ?? (category || t.category)}</span>
                <select aria-label={t.category} value={category} onChange={e => choose(e.target.value)}>
                  <option value="">{t.category}</option>
                  {data.keys.map(key => <option value={key} key={key}>{data.categories.get(key)?.[lang] ?? key}</option>)}
                </select>
              </label>}
          </div>
          {!sortFirst && sort}
        </>}
      </div>
      {data?.untranslated && <p className="warning" role="status"><span aria-hidden="true">⚠</span> {t.original}</p>}
      {failed ? <section className="notice">
        <h2 role="alert"><span aria-hidden="true">⚠</span> {t.failed}</h2>
        <button className="action" onClick={retry}>{t.retry}</button>
      </section> : !data ? <>
        <p role="status">{t.fetching}</p>
        <div aria-hidden="true" className="cards skeleton">{[1,2,3,4,5].map(n => <div key={n} />)}</div>
      </> : !data.rows.length ? <h2 className="notice">{t.empty}</h2> :
        !items.length ? <section className="notice">
          <h2>{t.noMatches}</h2>
          <button className="action" onClick={() => { choose(""); clear(); }}>{t.resetFilters}</button>
        </section> : <Cards heading={heading} items={items} repeated={data.repeated[lang]} limit={limit} lang={lang}
          open={open} more={() => setLimit(n => n + pageSize)} />}
      {data?.buildId && <p className="build caption" title={data.buildId}>{t.build} / {data.buildId.slice(0, 12)}</p>}
      {start !== undefined && <AssetViewer items={items} start={start} lang={lang}
        untranslated={data?.untranslated} fallback={heading} onClose={close} />}
    </main>
  </>;
}
