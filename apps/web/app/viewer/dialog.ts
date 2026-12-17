import { useLayoutEffect, useRef, useState, type RefObject } from "react";

type Mode = "normal" | "native" | "window";

export function useDialog(fallback: RefObject<HTMLElement | null>, onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const actions = useRef({ expand() {}, dismiss() {} });

  useLayoutEffect(() => {
    const element = dialog.current!, panel = container.current!, button = toggle.current!;
    const opener = document.activeElement as HTMLElement | null;
    const x = scrollX, y = scrollY;
    const html = document.documentElement;
    const { overflow, scrollbarGutter } = html.style;
    if (innerWidth > html.clientWidth) html.style.scrollbarGutter = "stable";
    html.style.overflow = "hidden";
    let current: Mode = "normal";
    let pending = false, closing = false, alive = true;
    let consume = false;
    const native = () => document.fullscreenElement === panel;
    function change(next: Mode) {
      if (next === current) return;
      current = next;
      setMode(next);
      if (next === "normal" && !closing) button.focus();
    }
    function sync() {
      if (native()) change("native");
      else if (current === "native") {
        // Системный Escape может снять fullscreen до cancel и не дать keydown странице.
        consume = true;
        change("normal");
      }
    }
    async function expand() {
      if (pending || closing) return;
      if (current === "window") return change("normal");
      const exiting = native();
      pending = true;
      try {
        if (exiting) await document.exitFullscreen();
        else await panel.requestFullscreen();
        if (alive && !closing) sync();
      } catch {
        if (alive && !closing && !exiting && !native()) change("window");
      } finally { pending = false; }
    }
    async function dismiss() {
      if (closing) return;
      closing = true;
      if (native()) {
        try { await document.exitFullscreen(); } catch { /* close удалит элемент из верхнего слоя */ }
      }
      if (alive) element.close();
    }
    actions.current = { expand, dismiss };

    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "Escape") {
        if (event.repeat) { event.preventDefault(); return; }
        consume = current !== "normal" || native();
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(element.querySelectorAll<HTMLElement>(
        'button:enabled, summary, [tabindex="0"], a[href]'));
      const first = controls[0], last = controls.at(-1)!;
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    function cancel(event: Event) {
      if (closing || consume || current !== "normal" || native()) {
        event.preventDefault();
        if (current === "window") change("normal");
        consume = false;
      } else closing = true;
    }
    const release = () => {
      html.style.overflow = overflow;
      html.style.scrollbarGutter = scrollbarGutter;
    };
    function finish() {
      if (!alive) return;
      alive = false;
      release();
      onClose();
      requestAnimationFrame(() => {
        window.scrollTo({ left: x, top: y, behavior: "instant" });
        (opener?.isConnected && opener !== document.body ? opener : fallback.current)?.focus({ preventScroll: true });
      });
    }
    element.addEventListener("cancel", cancel);
    element.addEventListener("close", finish);
    element.addEventListener("keydown", keydown);
    document.addEventListener("fullscreenchange", sync);
    element.showModal();
    close.current!.focus({ preventScroll: true });
    return () => {
      alive = false;
      release();
      element.removeEventListener("cancel", cancel);
      element.removeEventListener("close", finish);
      element.removeEventListener("keydown", keydown);
      document.removeEventListener("fullscreenchange", sync);
    };
  }, [fallback, onClose]);
  return { dialog, container, toggle, close, mode, actions };
}
