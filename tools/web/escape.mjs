// Без аргументов ввод Escape остаётся за человеком. Режим --auto только для технического контроля.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const auto = process.argv.includes("--auto");
const browser = await chromium.launch({ channel: "chrome", headless: auto });
const folder = "work/task-007";
mkdirSync(folder, { recursive: true });
const records = [];
const file = folder + (auto ? "/escape-auto.json" : "/escape-manual-" + Date.now() + ".json");
const save = () => writeFileSync(file, JSON.stringify({ browser: browser.version(), auto, records }, null, 2));

try {
  for (const mode of ["native", "missing", "reject"]) {
    const page = await browser.newPage({ locale: "ru", viewport: auto ? { width: 1280, height: 720 } : null });
    const response = page.waitForResponse("**/catalog/index.json");
    await page.goto("http://127.0.0.1:3001/");
    const { buildId } = await (await response).json();
    const record = { buildId, mode, events: [] };
    records.push(record);
    await page.exposeFunction("logViewer", event => { record.events.push(event); save(); });
    await page.evaluate(mode => {
      if (mode !== "native") Object.defineProperty(Element.prototype, "requestFullscreen", {
        value: mode === "missing" ? undefined : () => Promise.reject(new Error("отказ")),
      });
      document.body.style.minHeight = "150vh";
      scrollTo(0, 150);
      function log(event, repeat) {
        const el = document.activeElement;
        window.logViewer({ at: performance.now(), event, repeat, y: scrollY, focus: el.title || el.className,
          modal: !!document.querySelector("dialog:modal"), fullscreen: document.fullscreenElement?.className ?? null,
          mode: document.querySelector("dialog")?.dataset.modeView });
      }
      for (const name of ["keydown", "keyup", "cancel", "fullscreenchange", "focusin", "close"]) {
        document.addEventListener(name, e => {
          if (!e.key || e.key === "Escape") log(name, e.repeat);
        }, true);
      }
      window.note = log;
    }, mode);
    const open = page.locator(".action");
    await open.click();
    await page.locator('[data-state="ready"]').waitFor();
    const y = await page.evaluate(() => scrollY);
    await page.getByTitle("На весь экран").click();
    await page.getByTitle("Свернуть").waitFor();
    assert.equal(await page.evaluate(() => document.fullscreenElement?.className ?? null),
      mode === "native" ? "viewer-container" : null);
    await page.evaluate(() => window.note("expanded"));
    console.log(mode, auto ? "Автопроверка" : "Нажмите Escape, отпустите и дождитесь сворачивания. Затем нажмите Escape ещё раз.");
    if (auto) {
      if (mode === "native") {
        await page.evaluate(async () => {
          await document.exitFullscreen();
          document.querySelector("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
        });
      } else await page.keyboard.press("Escape");
    }
    await page.waitForFunction(() => document.querySelector('dialog:modal [title="На весь экран"]') === document.activeElement,
      undefined, { timeout: 120000 });
    await page.evaluate(() => window.note("restored"));
    if (auto) await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.activeElement.matches(".action") && !document.querySelector("dialog"),
      undefined, { timeout: 120000 });
    await page.evaluate(() => window.note("finished"));
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => scrollY), y);
    assert.equal(record.events.filter(e => e.event === "close").length, 1);
    record.completed = true;
    save();
    await page.close();
  }
  console.log(file);
} finally {
  save();
  await browser.close();
}
