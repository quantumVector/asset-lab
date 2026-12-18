// Физический ввод остаётся за человеком. Playwright также создаёт isTrusted-события.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const auto = process.argv.includes("--auto");
const port = Number(process.env.PORT ?? 3001);
const base = "http://127.0.0.1:" + port + "/";
const folder = "work/task-008";
mkdirSync(folder, { recursive: true });
const records = [];
const file = folder + "/escape-" + (auto ? "auto-" : "manual-") + Date.now() + ".json";
const browser = await chromium.launch({ channel: "chrome", headless: auto });
const save = () => writeFileSync(file, JSON.stringify({ browser: browser.version(), auto, base, records }, null, 2));
console.log(file);

function observe(mode) {
  if (mode === "missing" || mode === "reject") Object.defineProperty(Element.prototype, "requestFullscreen", {
    value: mode === "missing" ? undefined : () => Promise.reject(new Error("отказ")),
  });
  document.body.style.minHeight = "150vh";
  scrollTo(0, 150);
  const describe = el => el?.title || el?.className || el?.nodeName;
  function log(event, data = {}) {
    return window.logViewer({ at: performance.now(), event, ...data, y: scrollY,
      focus: describe(document.activeElement), focused: document.hasFocus(), visibility: document.visibilityState,
      modal: !!document.querySelector("dialog:modal"), fullscreen: document.fullscreenElement?.className ?? null,
      mode: document.querySelector("dialog")?.dataset.modeView });
  }
  for (const name of ["keydown", "keyup", "cancel", "fullscreenchange", "fullscreenerror", "focusin", "close",
    "click", "pointerdown", "visibilitychange"]) {
    document.addEventListener(name, e => {
      const data = { trusted: e.isTrusted, target: describe(e.target), cancelable: e.cancelable };
      if (e instanceof KeyboardEvent) {
        const known = ["Escape", "Tab", "Enter", "Space"].includes(e.code) || e.key === "Escape";
        Object.assign(data, { key: known ? e.key : "other", code: known ? e.code : "other", repeat: e.repeat,
          alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, meta: e.metaKey });
      }
      log(name, data);
    }, true);
  }
  // cancel не всплывает. Слушатель на самом dialog ставится после обработчика приложения.
  window.arm = manual => {
    window.exited = mode !== "native";
    document.addEventListener("fullscreenchange", () => { window.exited = !document.fullscreenElement; });
    if (manual) {
      const help = document.querySelector("#viewer-help");
      const dialog = document.querySelector("dialog");
      const prompt = () => {
        const expanded = !!document.fullscreenElement || dialog.dataset.modeView === "window";
        help.textContent = window.invalid ? "Клик прервал проверку. Для свободного режима откройте /escape"
          : expanded ? "Только Escape — свернуть" : "Только Escape — закрыть";
      };
      new MutationObserver(prompt).observe(dialog, { attributes: true, attributeFilter: ["data-mode-view"] });
      document.addEventListener("fullscreenchange", prompt);
      for (const name of ["pointerdown", "click"]) document.addEventListener(name, () => {
        window.invalid = true;
        prompt();
      }, true);
      prompt();
    }
    document.addEventListener("keyup", e => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) window.released = true;
    }, true);
    const dialog = document.querySelector("dialog");
    dialog.addEventListener("cancel", e => log("cancel-result", { prevented: e.defaultPrevented }));
    dialog.addEventListener("keydown", e => log("keydown-result", { prevented: e.defaultPrevented }));
    return log("armed");
  };
  for (const name of ["focus", "blur"]) window.addEventListener(name, () => log("window-" + name));
  window.note = log;
}

function validate(record) {
  const { events, mode } = record;
  const armed = events.findIndex(e => e.event === "armed");
  assert.ok(armed >= 0 && events[armed].focused && events[armed].modal);
  const input = events.slice(armed + 1);
  assert.ok(!input.some(e => ["click", "pointerdown"].includes(e.event)), "После старта использована мышь");
  const restored = input.findIndex(e => e.event === "restored");
  const down = e => e.event === "keydown" && e.key === "Escape" && !e.repeat && e.trusted;
  const cancel = e => e.event === "cancel" && e.trusted;
  if (mode !== "normal") {
    assert.ok(restored >= 0);
    const first = input.slice(0, restored);
    if (mode === "native") {
      assert.equal(first.filter(e => e.event === "fullscreenchange" && !e.fullscreen && e.trusted).length, 1);
      record.systemExitOnly = !first.some(down);
    } else {
      assert.equal(first.filter(down).length, 1);
      assert.ok(first.some(cancel));
      assert.ok(first.some(e => e.event === "cancel-result" && e.prevented));
    }
    assert.ok(!first.some(e => e.event === "close"));
  }
  const last = input.slice(restored + 1);
  assert.equal(last.filter(down).length, 1, "Нет отдельного Escape для закрытия");
  assert.equal(last.filter(cancel).length, 1);
  assert.ok(last.some(e => e.event === "keyup" && e.key === "Escape" && e.trusted));
  assert.ok(last.some(e => e.event === "cancel-result" && !e.prevented));
  assert.equal(input.filter(e => e.event === "close").length, 1);
  assert.equal(input.at(-1).y, record.y);
}

try {
  for (const mode of ["normal", "native", "missing", "reject"]) {
    const page = await browser.newPage({ locale: "ru", viewport: auto ? { width: 1280, height: 720 } : null });
    const response = page.waitForResponse("**/catalog/index.json");
    await page.goto(base);
    const { buildId } = await (await response).json();
    const record = { buildId, mode, events: [], completed: false };
    records.push(record);
    save();
    await page.exposeFunction("logViewer", event => { record.events.push(event); save(); });
    await page.evaluate(observe, mode);
    await page.bringToFront();
    await page.locator(".action").click();
    await page.locator('[data-state="ready"]').waitFor();
    record.y = await page.evaluate(() => scrollY);
    if (mode !== "normal") {
      await page.getByTitle("На весь экран").click();
      await page.getByTitle("Свернуть").waitFor();
    }
    assert.equal(await page.evaluate(() => document.fullscreenElement?.className ?? null),
      mode === "native" ? "viewer-container" : null);
    await page.locator(".viewport").focus();
    await page.waitForFunction(() => document.hasFocus() && document.activeElement.matches(".viewport"));
    const prompt = mode === "normal" ? "Escape — закрыть" : "Escape — свернуть. Дождитесь второй подсказки";
    await page.evaluate(manual => window.arm(manual), !auto);
    console.log(mode, auto ? "Автопроверка" : prompt);
    if (mode !== "normal") {
      if (auto) await page.keyboard.press("Escape");
      await page.waitForFunction(() => window.invalid || window.exited && !document.fullscreenElement &&
        document.querySelector('dialog:modal [title="На весь экран"]') === document.activeElement,
        undefined, { timeout: 120000 });
      assert.ok(!await page.evaluate(() => window.invalid), "Посторонний ввод после старта");
      await page.evaluate(() => window.note("restored"));
    }
    if (auto) await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.invalid || document.activeElement.matches(".action") && !document.querySelector("dialog"),
      undefined, { timeout: 120000 });
    assert.ok(!await page.evaluate(() => window.invalid), "Посторонний ввод после старта");
    await page.waitForFunction(y => window.released && scrollY === y, record.y);
    await page.evaluate(() => window.note("finished"));
    validate(record);
    record.completed = true;
    save();
    await page.close();
  }
} catch (error) {
  if (records.length) records.at(-1).error = error.message;
  throw error;
} finally {
  save();
  await browser.close();
}
