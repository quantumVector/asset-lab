// Запуск на двух локальных стендах одной production-сборки. Выход только в work/.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { current } from "./release.ts";

const real = "http://127.0.0.1:3001/", demo = "http://127.0.0.1:3002/";
const dir = "work/task-008";
mkdirSync(dir, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const browser = await chromium.launch({ channel: "chrome" });
const report = { buildId: current(), browser: browser.version(), errors: [], runs: [] };
async function visit(base, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, locale: "ru" });
  page.on("pageerror", e => report.errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") report.errors.push(m.text()); });
  page.on("requestfailed", r => report.errors.push([r.url(), r.failure()]));
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(2500);
    window.frames3D = [];
    document.addEventListener("assetlab-frame", e => window.frames3D.push(e.detail));
    const get = HTMLCanvasElement.prototype.getContext;
    window.contexts3D = 0;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (String(args[0]).startsWith("webgl")) window.contexts3D++;
      return get.apply(this, args);
    };
  });
  const index = page.waitForResponse("**/catalog/index.json");
  await page.goto(base);
  assert.equal((await (await index).json()).buildId, report.buildId);
  await page.locator(".card").first().waitFor();
  await page.locator(".card img").first().evaluate(img => img.decode());
  return page;
}

async function scale(width, height) {
  const page = await visit(demo, width, height);
  const run = { width, height, steps: [] };
  report.runs.push(run);
  await page.waitForLoadState("networkidle");
  // Два кадра включают раскладку и возможность показа. Без задержек ввода Playwright.
  const step = async (action, arg = "") => {
    const sample = await page.evaluate(async ([action, arg]) => {
      const paint = () => new Promise(resolve => requestAnimationFrame(resolve));
      const start = performance.now();
      if (action === "type") {
        const input = document.querySelector("input");
        for (let i = 1; i <= arg.length; i++) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, arg.slice(0, i));
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        await new Promise((resolve, reject) => {
          setTimeout(() => reject(new Error("search")), 3000);
          const observer = new MutationObserver(() => { observer.disconnect(); resolve(); });
          observer.observe(document.querySelector(".total"), { subtree: true, childList: true, characterData: true });
        });
      }
      if (action === "clear") document.querySelector(".search button").click();
      if (action === "sort") {
        const select = document.querySelector(".sort select");
        select.value = arg;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (action === "filter") document.querySelectorAll(".categories button")[Number(arg)].click();
      if (action === "more") document.querySelector(".more").click();
      await paint();
      await paint();
      const ms = performance.now() - start;
      const cards = document.querySelectorAll(".card");
      const resources = performance.getEntriesByType("resource");
      return { action, arg, ms, dom: document.getElementsByTagName("*").length, cards: cards.length,
        total: document.querySelector(".total span").textContent, focus: [...cards].indexOf(document.activeElement),
        png: resources.filter(r => r.name.endsWith(".png")).length, requests: resources.length,
        transferred: resources.reduce((n, r) => n + r.transferSize, 0) };
    }, [action, arg]);
    run.steps.push(sample);
    return sample;
  };
  const initial = await step("initial");
  assert.equal(initial.cards, 40);
  assert(initial.png > 0 && initial.png < 40);
  assert.equal((await step("type", "кактус test")).total, "42");
  await step("clear");
  assert.equal((await step("filter", "2")).total, "125");
  await step("sort", "name");
  await step("sort", "count");
  await step("filter", "0");
  for (let offset = 40; offset < 500; offset += 40) {
    const sample = await step("more");
    assert.equal(sample.cards, Math.min(500, offset + 40));
    assert.equal(sample.focus, offset);
  }
  await page.waitForTimeout(500);
  await step("end");
  run.before = await page.evaluate(() => ({
    contexts: window.contexts3D, canvases: document.querySelectorAll("canvas").length,
    requests: performance.getEntriesByType("resource").map(r => new URL(r.name).pathname),
  }));
  assert.equal(run.before.contexts + run.before.canvases, 0);
  assert(!run.before.requests.some(path => path.endsWith(".glb")));
  await page.close();
}

async function roundTrip() {
  const page = await visit(real, 1440, 900);
  const read = async (base, name) => (await page.request.get(base + "catalog/" + name + ".json")).json();
  const original = await read(real, "index");
  const [asset] = original.assets;
  assert.equal(original.assets.length, 1);
  assert.equal(asset.id + "/" + asset.version, "wooden-crate-a/v001");
  assert.equal(asset.assetSha256, "1051cc65fe1e4f2c9d6f02b8f6dcfd1624a1429a301a9bcf79564c61a58c97c5");
  assert.equal(asset.glbSha256, "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16");
  assert.equal(sha(await (await page.request.get(real + asset.preview.slice(1))).body()), asset.previewSha256);
  assert.equal((await page.request.get(demo + asset.glb.slice(1))).status(), 404);
  const second = (await read(demo, "index")).assets[0];
  assert.equal((await page.request.get(real + second.glb.slice(1))).status(), 404);
  // Только в этой вкладке, без изменения серверов и описи.
  for (const name of ["index", "translations"]) {
    const json = await read(real, name), extra = await read(demo, name);
    assert.equal(extra.buildId, report.buildId);
    json.assets.push(extra.assets[0]);
    if (json.categories) json.categories.push(extra.categories.find(c => c.key === second.category));
    await page.route("**/catalog/" + name + ".json", r => r.fulfill({ json }));
  }
  await page.route("**/catalog/demo-prop-*/**", async r => {
    const response = await page.request.get(r.request().url().replace(real, demo));
    await r.fulfill({ response });
  });
  // Отдельный диагностический прогон. Учитываем фактические вызовы WebGL
  // в буфер тени и на экран. Предрасчёт окружения хранится отдельно.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    let draws = [];
    window.passes = [];
    for (const method of ["drawElements", "drawArrays", "drawArraysInstanced", "drawElementsInstanced"]) {
      const draw = gl[method];
      gl[method] = function (...args) {
        draws.push({ method, framebuffer: !!this.getParameter(this.DRAW_FRAMEBUFFER_BINDING),
          viewport: Array.from(this.getParameter(this.VIEWPORT)), mode: args[0],
          count: method.includes("Elements") ? args[1] : args[2] });
        return draw.apply(this, args);
      };
    }
    document.addEventListener("assetlab-frame", e => {
      window.passes.push({ frame: e.detail, draws: draws.splice(-e.detail.calls), setup: draws.length });
      draws = [];
    });
  });
  await page.reload();
  const first = page.locator(".card").first();
  await first.waitFor();
  const received = report.received = [];
  const shots = [];
  for (const [i, item] of [asset, second, asset].entries()) {
    const response = page.waitForResponse(real + item.glb.slice(1));
    if (!i) await first.click();
    else await page.getByTitle(i === 1 ? "Следующая модель" : "Предыдущая модель").click();
    const hash = sha(await (await response).body());
    assert.equal(hash, item.glbSha256);
    await page.locator('[data-state="ready"]').waitFor();
    const frame = await page.evaluate(() => window.frames3D.at(-1));
    assert.equal(frame.azimuth, 32);
    assert.equal(frame.zoom, 1);
    assert.equal(frame.fov, 30);
    assert.equal(frame.wire, false);
    // Убрать курсор с навигации, чтобы в снимок сцены не попала подсказка.
    await page.mouse.move(0, 0);
    const image = await page.locator(".viewport").screenshot({ path: dir + "/switch-" + i + ".png" });
    shots.push(sha(image));
    received.push({ id: item.id, hash, frame, screenshot: shots.at(-1) });
    if (!i) {
      await page.locator("summary").click();
      const details = await page.locator("dd").allTextContents();
      assert.deepEqual(details, [asset.version, asset.triangles.toLocaleString("ru-RU"),
        asset.bytes.toLocaleString("ru-RU"), asset.attribution, "Не указана"]);
      report.fields = details;
      await page.locator("summary").click();
      await page.locator(".viewport").press("ArrowRight");
      await page.getByTitle("Сетка").click();
      await page.waitForFunction(() => window.frames3D.at(-1).wire && window.frames3D.at(-1).azimuth === 42);
    }
  }
  report.passes = await page.evaluate(() => window.passes);
  const initial = report.passes[0];
  assert.equal(initial.frame.calls, 5);
  assert.equal(initial.draws.filter(d => d.framebuffer && d.viewport[2] === 1024).length, 2);
  assert.equal(initial.draws.filter(d => !d.framebuffer).length, 3);
  assert.equal(shots[0], shots[2]);
  assert.notEqual(shots[0], shots[1]);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.matches(".card"));
  await page.close();
}

try {
  for (const [w,h] of [[1440,900],[768,1024],[360,780]]) await scale(w,h);
  await roundTrip();
  assert.deepEqual(report.errors, []);
  console.log(report.runs.map(r => r.steps.map(s => Math.round(s.ms))), report.received.map(r => r.hash));
} finally {
  writeFileSync(dir + "/gallery.json", JSON.stringify(report, null, 2));
  await browser.close();
}
