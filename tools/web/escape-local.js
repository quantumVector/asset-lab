// Свободный режим без таймера, автоматики ввода и передачи журнала на сервер.
const windowOnly = new URLSearchParams(location.search).has("window");
if (windowOnly) Object.defineProperty(Element.prototype, "requestFullscreen", { value: undefined });
// Дождаться загрузки индекса и гидратации, прежде чем менять DOM приложения.
const buildId = await new Promise(resolve => {
  const observer = new MutationObserver(check);
  function check() {
    const caption = document.querySelector("main .caption[title]");
    if (caption && document.querySelector(".launcher")) {
      observer.disconnect();
      resolve(caption.title);
    }
  }
  observer.observe(document.body, { childList: true, subtree: true });
  check();
});
const events = [];
const panel = document.createElement("aside");
panel.id = "escape-monitor";
panel.style.cssText = "background:#172033;color:#f4f7fc;font:13px/1.45 system-ui;padding:8px 16px;overflow-wrap:anywhere";
const status = document.createElement("strong");
const line = document.createElement("div");
const history = document.createElement("div");
history.style.color = "#94e7cf";
const tools = document.createElement("div");
const download = document.createElement("a");
download.textContent = "Скачать JSON";
download.href = "#";
download.onclick = e => {
  e.preventDefault();
  const data = { buildId, browser: navigator.userAgent, windowOnly, events };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  link.download = "escape-free-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const swap = document.createElement("a");
swap.href = windowOnly ? "/escape" : "/escape?window";
swap.textContent = windowOnly ? "Системный режим" : "Проверить оконный режим";
download.style.cssText = swap.style.cssText = "color:inherit;text-decoration:underline";
tools.append(download, " · ", swap, " · ", buildId.slice(0, 12));
panel.append(status, line, history, tools);

function describe(el) {
  return el?.closest?.("button")?.title || el?.getAttribute?.("class") || el?.nodeName;
}
function snapshot() {
  const dialog = document.querySelector("dialog:modal");
  const fullscreen = document.fullscreenElement;
  const layout = dialog?.dataset.modeView;
  const mode = !dialog ? "closed" : fullscreen === dialog.querySelector(".viewer-container") ? "native"
    : layout === "window" ? "window" : "normal";
  return { mode, layout, fullscreen: describe(fullscreen), focus: describe(document.activeElement),
    focused: document.hasFocus(), selected: !getSelection()?.isCollapsed };
}
let previous, down = 0, up = 0;
const recent = [];
function show(event, detail = {}) {
  const state = snapshot();
  const closed = state.mode === "closed";
  const parent = closed ? document.querySelector("main") : document.querySelector("dialog .viewer-container");
  if (parent && panel.parentNode !== parent) parent.prepend(panel);
  tools.hidden = !closed;
  const action = closed ? "Откройте модель" : state.mode === "normal" ? "Escape — закрыть" : "Escape — свернуть";
  const result = previous !== state.mode ? state.mode : "";
  previous = state.mode;
  const row = { at: Math.round(performance.now()), event, ...detail, ...state };
  events.push(row);
  if (events.length > 2000) events.shift();
  if (detail.escape || ["cancel", "close", "fullscreenchange", "fullscreenerror"].includes(event) || result) {
    recent.push([detail.escape ? "Esc " + event : event, result].filter(Boolean).join(" → "));
    if (recent.length > 5) recent.shift();
  }
  status.textContent = state.mode + " · " + action + (windowOnly ? " · без Fullscreen API" : "");
  if (detail.escape && event === "keydown") down++;
  if (detail.escape && event === "keyup") up++;
  line.textContent = "Escape ↓ " + down + " ↑ " + up + " · " + (state.focused ? "Фокус " + state.focus : "Окно без фокуса") +
    (state.selected ? " · текст выделен" : "") + " · " + (state.fullscreen || "без fullscreen") +
    (closed ? "" : " · после закрытия доступен JSON");
  history.textContent = recent.join(" · ");
  return row;
}

for (const name of ["keydown", "keyup", "cancel", "close", "fullscreenchange", "fullscreenerror",
  "click", "focusin", "selectionchange", "visibilitychange"]) {
  document.addEventListener(name, e => {
    const detail = { target: describe(e.target), trusted: e.isTrusted };
    if (e instanceof KeyboardEvent) {
      // Не записываем текст и коды прочих клавиш.
      detail.escape = e.key === "Escape" || e.code === "Escape" || e.key === "Esc";
      Object.assign(detail, { repeat: e.repeat, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey });
    }
    const row = show(name, detail);
    setTimeout(() => { row.prevented = e.defaultPrevented; row.after = snapshot(); }, 0);
  }, true);
}
for (const name of ["focus", "blur"]) window.addEventListener(name, () => show("window-" + name));
new MutationObserver(() => show("layout")).observe(document.body, {
  subtree: true, attributes: true, attributeFilter: ["data-mode-view", "open"],
});
show("start");
