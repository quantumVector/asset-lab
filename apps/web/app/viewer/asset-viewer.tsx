"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useDialog } from "./dialog";
import { bindCamera } from "./controls";
import { adjust, initial, remember, verified, type Asset, type View } from "./model";
import { labels, reasoningEfforts, triangles, type Language } from "./labels";
import { Icon, type IconName } from "./icons";

type Status = "loading" | "ready" | "unavailable" | "lost" | "error";
type Props = {
  items: readonly Asset[];
  start: number;
  lang: Language;
  fallback: RefObject<HTMLElement | null>;
  untranslated?: boolean;
  onClose: () => void;
};

export function AssetViewer({ items, start, lang, fallback, untranslated, onClose }: Props) {
  const [list] = useState(() => items.slice());
  const [index, setIndex] = useState(start);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>("loading");
  const [missing, setMissing] = useState(false);
  const [wire, setWire] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const update = useRef<(f: (view: View) => View) => void>(() => {});
  const operation = useRef(0);
  const { dialog, container, toggle, close, mode, actions } = useDialog(fallback, onClose);
  const item = list[index], t = labels[lang], ready = status === "ready";
  const number = new Intl.NumberFormat(lang === "ru" ? "ru-RU" : "en-US");

  useLayoutEffect(() => {
    const panel = container.current!;
    const stage = scene.current!.parentElement!;
    const parts = panel.querySelectorAll(".viewer-heading > div");
    function fitHeading() {
      // Всегда примеряем полную шапку, в том числе после смены модели и увеличения окна.
      panel.removeAttribute("data-compact");
      const bottom = stage.getBoundingClientRect().bottom + panel.scrollTop;
      const inset = parseFloat(getComputedStyle(panel).paddingBottom);
      panel.toggleAttribute("data-compact", bottom + inset > panel.getBoundingClientRect().bottom + 0.5);
    }
    fitHeading();
    const observer = new ResizeObserver(fitHeading);
    for (const part of [panel, stage, ...parts]) observer.observe(part);
    window.addEventListener("resize", fitHeading);
    document.fonts.addEventListener("loadingdone", fitHeading);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fitHeading);
      document.fonts.removeEventListener("loadingdone", fitHeading);
    };
  }, [container, item, mode]);

  useEffect(() => {
    const host = scene.current!;
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = document.createElement("canvas");
    const id = operation.current;
    const active = () => !signal.aborted && operation.current === id && dialog.current?.open;
    function fail(reason: Status) {
      if (!active()) return;
      setStatus(reason);
      controller.abort();
    }
    async function load() {
      const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
      if (!context) return fail("unavailable");
      host.append(canvas);
      let mounted = false;
      signal.addEventListener("abort", () => {
        update.current = () => {};
        canvas.remove();
        if (!mounted) context.getExtension("WEBGL_lose_context")?.loseContext();
      }, { once: true });
      canvas.addEventListener("webglcontextlost", () => fail("lost"), { signal });
      const [studio, buffer] = await Promise.all([import("./studio"), verified(item, signal)]);
      if (!active()) return;
      let view = initial;
      const render = await studio.mount(canvas, buffer, signal, () => {
        if (!active()) return;
        remember(item, buffer);
        setStatus("ready");
        bindCamera(host, f => update.current(f), signal);
      }, () => fail("error"));
      if (!active() || !render) return;
      mounted = true;
      update.current = f => {
        if (!active()) return;
        view = f(view);
        setWire(view.wire);
        render(view);
      };
    }
    load().catch(() => fail("error"));
    return () => controller.abort();
  }, [item, attempt, dialog]);

  const resume = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!ready || !resume.current) return;
    if (document.activeElement === close.current) resume.current.focus({ preventScroll: true });
    resume.current = null;
  }, [ready, close]);

  function move(step: number) {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.closest(".viewer-tools, .viewer-status") && focused !== toggle.current) {
      resume.current = step ? focused : scene.current;
      close.current?.focus({ preventScroll: true });
    } else resume.current = null;
    operation.current++;
    setIndex(i => (i + step + list.length) % list.length);
    setAttempt(n => n + 1);
    setStatus("loading");
    setMissing(false);
    setWire(false);
  }
  function zoom(factor: number) { update.current(v => adjust(v, 0, 0, factor)); }
  function keys(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey && e.key !== "+") return;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable], [role=slider], [role=combobox]")) return;
    const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
    const dy = Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown");
    if (ready && (e.key === "+" || e.key === "-")) zoom(e.key === "+" ? 1.18 : 1 / 1.18);
    else if (target === scene.current && (dx || dy)) update.current(v => adjust(v, dx * 10, dy * 10));
    else if (dx && list.length > 1) move(dx);
    else return;
    e.preventDefault();
  }
  function button(icon: Exclude<IconName, "cube">, click: () => void, disabled = false, text = false, ref?: RefObject<HTMLButtonElement | null>) {
    const label = t[icon];
    return <button type="button" ref={ref} disabled={disabled} aria-label={label} title={label}
      aria-pressed={icon === "wire" ? wire : undefined} onClick={click}>
      <Icon name={icon} />{text && label}
    </button>;
  }
  const fields = [
    [t.version, item.version], [t.triangles, number.format(item.triangles)],
    [t.size, number.format(item.bytes)], [t.credit, item.attribution], [t.license, item.license ?? t.unspecified],
  ];
  const caption = <>{item.category} · {triangles(item.triangles, lang)}
    {" · "}{number.format(index + 1)} {t.of} {number.format(list.length)}</>;
  return <dialog ref={dialog} aria-labelledby="asset-title" className="viewer" data-mode-view={mode} onKeyDown={keys}>
    <div className="viewer-container" ref={container}>
      <div className="viewer-heading">
        <div className="viewer-title" aria-live="polite" aria-atomic="true">
          <h2 id="asset-title">{item.title}</h2>
          <p>{caption}</p>
        </div>
        <div className="viewer-nav">
          {button("previous", () => move(-1), list.length === 1)}
          {button("next", () => move(1), list.length === 1)}
          {button("close", () => actions.current.dismiss(), false, false, close)}
        </div>
      </div>
      <div className="viewer-stage">
        <div ref={scene} className="viewport" tabIndex={0} role="group" aria-label={t.scene}
          aria-describedby={ready ? "viewer-help" : undefined} data-state={status} />
        {!ready && (missing ? <p>{t.preview}</p> :
          /* eslint-disable-next-line @next/next/no-img-element -- PNG из проверенного статического снимка */
          <img key={attempt} src={item.preview} alt="" onError={() => setMissing(true)} />)}
      </div>
      <div className="viewer-status">
        {ready && <p id="viewer-help">{t.help}</p>}
        {status === "loading" && <p role="status">{t.loading}</p>}
        {!ready && status !== "loading" && <div role="alert">
          <span aria-hidden="true">⚠</span> {t[status]}
          <button onClick={() => move(0)}>{t.retry}</button>
        </div>}
      </div>
      <div className="viewer-tools">
        {button("out", () => zoom(1 / 1.18), !ready)}
        {button("in", () => zoom(1.18), !ready)}
        {button("reset", () => update.current(v => ({ ...initial, wire: v.wire })), !ready, true)}
        {button("wire", () => update.current(v => ({ ...v, wire: !v.wire })), !ready, true)}
        {button(mode === "normal" ? "expand" : "shrink", () => actions.current.expand(), false, true, toggle)}
      </div>
      <div className="viewer-info">
        <p>{item.description}</p>
        {untranslated && <p>{t.original}</p>}
        <details>
          <summary>{t.info}</summary>
          <p className="viewer-full-title">{item.title}</p>
          <p className="viewer-details-caption">{caption}</p>
          <dl>
            {fields.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            {item.productionModels && <div>
              <dt>{t.aiModel}</dt>
              <dd><ul className="production-models">
                {item.productionModels.map(({ name, reasoningEffort, role }) => {
                  const effort = reasoningEfforts[lang][reasoningEffort];
                  return <li key={JSON.stringify([name, reasoningEffort, role])}>
                    <span>{name}{role && ` (${t.versionPreparation})`}</span>
                    <span>{t.reasoningEffort} · {effort.label}</span>
                    <p className="effort-description">{effort.description}</p>
                  </li>;
                })}
              </ul></dd>
            </div>}
          </dl>
        </details>
      </div>
    </div>
  </dialog>;
}
