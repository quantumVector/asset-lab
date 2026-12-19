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
    let exiting = false;
    const native = () => document.fullscreenElement === panel;
    // Один жест может дать клавиши, cancel и системный выход в разных очередях.
    let held = false, restored = false, awaitingRelease = false;
    let guard: number | undefined, fallbackRequest: number | undefined;
    function resetEscape() {
      clearTimeout(guard);
      clearTimeout(fallbackRequest);
      restored = awaitingRelease = false;
    }
    function markRestored(waitForRelease = true) {
      resetEscape();
      restored = true;
      // Система может скрыть keydown и передать keyup спустя всё время удержания.
      // Таймер для неоднозначного cancel не должен превращать этот keyup в новый жест.
      awaitingRelease = waitForRelease;
      // Если клавиша удерживается, ждём отпускания. Иначе ограничиваем защиту
      // от позднего cancel, чтобы не блокировать следующий запрос без клавиш.
      if (!held) guard = window.setTimeout(() => { restored = false; }, 350);
    }
    function change(next: Mode) {
      if (next === current) return;
      current = next;
      setMode(next);
      if (next === "normal" && !closing) button.focus();
    }
    function sync() {
      if (native()) {
        change("native");
      } else if (current === "native") {
        if (!exiting && !closing) markRestored();
        change("normal");
      }
    }
    async function shrink() {
      if (!native()) return change("normal");
      if (exiting) return;
      exiting = true;
      try { await document.exitFullscreen(); }
      catch { /* При отказе остаётся доступна кнопка сворачивания. */ }
      finally {
        if (alive && !closing) sync();
        exiting = false;
      }
    }
    async function expand() {
      if (pending || exiting || closing) return;
      resetEscape();
      if (current !== "normal" || native()) return shrink();
      pending = true;
      try {
        await panel.requestFullscreen();
        if (alive && !closing) sync();
      } catch {
        if (alive && !closing && !native()) change("window");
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

    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" && event.code !== "Escape" && event.key !== "Esc") return;
      if (event.altKey || event.metaKey || event.ctrlKey || closing || !element.open) return;
      if (event.repeat) { event.preventDefault(); return; }
      held = event.type === "keydown";
      if (held) resetEscape();
      else if (awaitingRelease || restored) return markRestored(false);

      // Даём штатному cancel или выходу браузера обработать жест первыми.
      // При одной видимой фазе клавиши используем тот же путь через cancel.
      clearTimeout(fallbackRequest);
      fallbackRequest = window.setTimeout(() => {
        if (closing || restored || !element.open) return;
        if (element.requestClose) element.requestClose();
        else if (element.dispatchEvent(new Event("cancel", { cancelable: true }))) element.close();
      }, 0);
    }
    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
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
      clearTimeout(fallbackRequest);
      if (closing || restored) {
        event.preventDefault();
      } else if (current !== "normal" || native()) {
        event.preventDefault();
        markRestored();
        void shrink();
      } else closing = true;
    }
    const release = () => {
      html.style.overflow = overflow;
      html.style.scrollbarGutter = scrollbarGutter;
    };
    function finish() {
      if (!alive) return;
      alive = false;
      resetEscape();
      release();
      onClose();
      requestAnimationFrame(() => {
        // Между close и раскладкой пользователь уже мог перейти, например, в поиск.
        if (document.activeElement !== document.body && document.activeElement !== opener) return;
        window.scrollTo({ left: x, top: y, behavior: "instant" });
        (opener?.isConnected && opener !== document.body ? opener : fallback.current)?.focus({ preventScroll: true });
      });
    }
    element.addEventListener("cancel", cancel);
    element.addEventListener("close", finish);
    element.addEventListener("keydown", keydown);
    document.addEventListener("keydown", escape, true);
    document.addEventListener("keyup", escape, true);
    document.addEventListener("fullscreenchange", sync);
    element.showModal();
    close.current!.focus({ preventScroll: true });

    // У заголовка и навигации одна строка или две. offsetTop не зависит от прокрутки.
    const stage = panel.querySelector<HTMLElement>(".viewer-stage")!;
    const fit = () => stage.style.setProperty("--stage-top", stage.offsetTop + "px");
    fit();
    const observer = new ResizeObserver(fit);
    for (const part of panel.querySelectorAll(".viewer-heading > div")) observer.observe(part);
    return () => {
      observer.disconnect();
      alive = false;
      release();
      element.removeEventListener("cancel", cancel);
      element.removeEventListener("close", finish);
      element.removeEventListener("keydown", keydown);
      resetEscape();
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("keyup", escape, true);
      document.removeEventListener("fullscreenchange", sync);
    };
  }, [fallback, onClose]);
  return { dialog, container, toggle, close, mode, actions };
}
