import { memo, useCallback, useLayoutEffect, useRef, useState, type RefCallback, type RefObject } from "react";
import { assetKey } from "@assetlab/asset-schema/catalog";
import { labels, numbers, reasoningEfforts, triangles, type Language } from "../viewer/labels";
import { Icon } from "../viewer/icons";
import type { Asset } from "../viewer/model";

type Props = {
  track: RefCallback<HTMLButtonElement>;
  item: Asset;
  lang: Language;
  position: number;
  eager: boolean;
  duplicate: boolean;
  open: (position: number) => void;
};

const Card = memo(function Card({ track, item, lang, position, eager, duplicate, open }: Props) {
  const [missing, setMissing] = useState(false);
  const t = labels[lang];
  const model = item.productionModels?.[0];
  const modelCaption = model
    ? `${model.name} · ${reasoningEfforts.en[model.reasoningEffort].label}`
    : undefined;
  return <li>
    <button ref={track} className="card launcher action" aria-haspopup="dialog"
      aria-label={[t.open, item.title, item.version, triangles(item.triangles, lang),
        ...(modelCaption ? [modelCaption] : [])].join(", ")}
      onClick={e => {
        e.currentTarget.focus({ preventScroll: true });
        open(position);
      }}>
      <span className="tile">
        {missing ? <span className="missing"><Icon name="cube" />{t.preview}</span> :
          /* eslint-disable-next-line @next/next/no-img-element -- PNG из статического снимка без прокси */
          <img alt="" src={item.preview} loading={eager ? "eager" : "lazy"}
            decoding="async" onError={() => setMissing(true)} />}
      </span>
      <span className="meta">
        <span className="name">
          <span>{item.title}</span>
          {duplicate && <small className="caption">{item.version}</small>}
        </span>
        <span className="poly caption" title={triangles(item.triangles, lang)}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
            <path d="M8 2 15 14H1Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>{numbers[lang].format(item.triangles)}
        </span>
      </span>
      {modelCaption && <span className="card-model caption" lang="en">{modelCaption}</span>}
    </button>
  </li>;
});

export function Cards({ heading, items, repeated, limit, lang, open, more }: {
  heading: RefObject<HTMLHeadingElement | null>;
  items: Asset[]; repeated: Set<string>; limit: number; lang: Language;
  open: Props["open"]; more: () => void;
}) {
  // React отсоединяет ref до удаления кнопки. Переводим только оставшийся на ней
  // фокус, в том числе если выдача обновилась уже после возврата из диалога.
  const track = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    return () => {
      if (document.activeElement === button) heading.current?.focus({ preventScroll: true });
    };
  }, [heading]);
  const grid = useRef<HTMLUListElement>(null);
  const next = useRef<number | null>(null);
  const [columns, setColumns] = useState(1);
  useLayoutEffect(() => {
    const list = grid.current!;
    const measure = () => setColumns(getComputedStyle(list).gridTemplateColumns.split(" ").length);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (next.current === null) return;
    const added = grid.current?.children[next.current]?.querySelector("button");
    added?.focus();
    next.current = null;
  }, [limit]);
  return <>
    <ul ref={grid} className="cards">
      {items.slice(0, limit).map((item, i) => <Card key={assetKey(item)} track={track} item={item}
        position={i} lang={lang} eager={i < columns} duplicate={repeated.has(item.title)} open={open} />)}
    </ul>
    {limit < items.length && <button className="more" onClick={() => {
      next.current = limit;
      more();
    }}>{labels[lang].more}</button>}
  </>;
}
