import { memo, useLayoutEffect, useRef, useState } from "react";
import { assetKey } from "@assetlab/asset-schema/catalog";
import { labels, numbers, triangles, type Language } from "../viewer/labels";
import { Icon } from "../viewer/icons";
import type { Asset } from "../viewer/model";

type Props = {
  item: Asset;
  lang: Language;
  position: number;
  eager: boolean;
  duplicate: boolean;
  open: (position: number) => void;
};

const Card = memo(function Card({ item, lang, position, eager, duplicate, open }: Props) {
  const [missing, setMissing] = useState(false);
  const t = labels[lang];
  return <li>
    <button className="card launcher action" aria-haspopup="dialog"
      aria-label={[t.open, item.title, item.version, triangles(item.triangles, lang)].join(", ")}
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
    </button>
  </li>;
});

export function Cards({ items, repeated, limit, lang, open, more }: {
  items: Asset[]; repeated: Set<string>; limit: number; lang: Language;
  open: Props["open"]; more: () => void;
}) {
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
      {items.slice(0, limit).map((item, i) => <Card key={assetKey(item)} item={item}
        position={i} lang={lang} eager={i < columns} duplicate={repeated.has(item.title)} open={open} />)}
    </ul>
    {limit < items.length && <button className="more" onClick={() => {
      next.current = limit;
      more();
    }}>{labels[lang].more}</button>}
  </>;
}
