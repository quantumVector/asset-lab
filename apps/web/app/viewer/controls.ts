import { adjust, type View } from "./model";

export function bindCamera(element: HTMLElement, update: (f: (v: View) => View) => void, signal: AbortSignal) {
  const points = new Map<number, PointerEvent>();
  function distance() {
    const [a, b] = points.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }
  element.addEventListener("pointerdown", e => {
    if (e.button !== 0 || points.size >= 2) return;
    element.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
  }, { signal });
  element.addEventListener("pointermove", e => {
    const from = points.get(e.pointerId);
    if (!from) return;
    const before = points.size === 2 ? distance() : 0;
    points.set(e.pointerId, e);
    if (before) {
      const factor = distance() / before;
      update(v => adjust(v, 0, 0, factor));
    } else {
      update(v => adjust(v, (from.clientX - e.clientX) / 2, (e.clientY - from.clientY) / 2));
    }
  }, { signal });
  function release(id: number) {
    points.delete(id);
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    element.addEventListener(name, e => release(e.pointerId), { signal });
  }
  signal.addEventListener("abort", () => points.forEach((_, id) => release(id)), { once: true });
  element.addEventListener("wheel", e => {
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode ? 16 : 1);
    update(v => adjust(v, 0, 0, Math.exp(-delta * (e.ctrlKey ? .01 : .002))));
  }, { passive: false, signal });
}
