// Предварительный замер локального production-снимка. Запуск из корня после start:local.
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const dir = "work/task-008";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const results = { browser: browser.version(), loads: [], motion: [], cycles: [], errors: [], warnings: [] };
const save = () => writeFileSync(dir + "/measure.json", JSON.stringify(results, null, 2));
const base = "http://127.0.0.1:" + (process.env.PORT ?? 3001) + "/";
const viewport = { width: 1440, height: 900 };

function observe() {
  const sample = window.sample = { frames: [], live: 0, contexts: 0 };
  const create = HTMLCanvasElement.prototype.getContext;
  const seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const gl = create.apply(this, args);
    if (gl && args[0] === "webgl2" && !seen.has(gl)) {
      seen.add(gl);
      sample.live++;
      sample.contexts++;
      this.addEventListener("webglcontextlost", () => sample.live--, { once: true });
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      sample.gpu = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }
    return gl;
  };
  document.addEventListener("click", e => {
    if (!e.target.closest(".action")) return;
    sample.frames = [];
    sample.start = performance.now();
    sample.preview = null;
    sample.ready = null;
    function tick() {
      if (document.querySelector('[data-state="ready"]')) sample.ready = performance.now() - sample.start;
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, true);
  document.addEventListener("load", e => {
    const image = e.target;
    if (image.matches?.(".viewer-stage img")) requestAnimationFrame(() => {
      if (image.isConnected) sample.preview = performance.now() - sample.start;
    });
  }, true);
  document.addEventListener("assetlab-frame", e => {
    sample.frames.push(performance.now());
    sample.last = e.detail;
    if (sample.frames.length === 1) sample.first = e.detail;
  });
}

async function open(page) {
  await page.locator(".action").click();
  await page.waitForFunction(() => window.sample.ready > 0);
  return page.evaluate(() => {
    const { start, preview, ready, last, first, gpu } = window.sample;
    const resources = performance.getEntriesByType("resource").filter(r => r.startTime >= start)
      .map(r => ({ path: new URL(r.name).pathname, bytes: r.transferSize, ms: r.duration }));
    return { preview, ready, last, first, gpu, resources, bytes: resources.reduce((s, r) => s + r.bytes, 0) };
  });
}

async function close(page) {
  await page.locator(".viewer-nav button").last().click();
  await page.waitForFunction(() => !document.querySelector("dialog") && window.sample.live === 0);
}

async function motion(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.getByTitle("Сбросить").click();
  const box = await page.locator(".viewport").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const record = await page.evaluate(async () => {
    const scene = document.querySelector(".viewport");
    const bounds = scene.getBoundingClientRect();
    const sample = window.sample;
    const start = performance.now();
    sample.frames = [];
    await new Promise(resolve => {
      function step() {
        const ms = performance.now() - start;
        if (ms >= 35000) return resolve();
        scene.dispatchEvent(new PointerEvent("pointermove", {
          pointerId: 1, clientX: bounds.x + bounds.width / 2 - 40 * (1 - Math.cos(Math.PI * ms / 1000)),
          clientY: bounds.y + bounds.height / 2, buttons: 1,
        }));
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    return { last: sample.last, times: sample.frames.map(t => t - start).filter(t => t >= 5000) };
  });
  await page.mouse.up();
  assert(record.times.length > 1 && record.last.azimuth > 65);
  const intervals = record.times.slice(1).map((t, i) => t - record.times[i]).sort((a, b) => a - b);
  const q = n => intervals[Math.ceil(n * intervals.length) - 1];
  results.motion.push({ width, height, box, p50: q(.5), p95: q(.95), ...record });
  console.log("motion", width, intervals.length, q(.5), q(.95));
  save();
}

async function visit(dpr = 1, profile = "loopback") {
  const page = await browser.newPage({ viewport, locale: "ru", deviceScaleFactor: dpr });
  await page.addInitScript(observe);
  page.on("console", m => {
    if (m.type() === "error") results.errors.push(m.text());
    if (m.type() === "warning" && !results.warnings.includes(m.text())) results.warnings.push(m.text());
  });
  page.on("pageerror", e => results.errors.push(e.message));
  page.on("requestfailed", r => results.errors.push([r.url(), r.failure()]));
  if (profile !== "loopback") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: 80, downloadThroughput: 1250000, uploadThroughput: 250000,
    });
  }
  const index = page.waitForResponse("**/catalog/index.json");
  await page.goto(base);
  const { buildId, assets: [asset] } = await (await index).json();
  results.buildId ??= buildId;
  assert.equal(results.buildId, buildId);
  results.asset = asset;
  await page.locator(".action").waitFor();
  await page.locator(".launcher img").evaluate(img => img.decode());
  return page;
}

try {
  for (const profile of ["loopback", "10/2-80"]) {
    for (let i = 0; i < 5; i++) {
      const page = await visit(1, profile);
      const launcher = await page.evaluate(() => performance.getEntriesByType("resource").filter(r => r.name.endsWith(".png")).map(r => ({ bytes: r.transferSize, ms: r.duration })));
      assert.equal(launcher.length, 1);
      const response = page.waitForResponse("**/*.glb");
      const cold = await open(page);
      const hash = createHash("sha256").update(await (await response).body()).digest("hex");
      assert.equal(hash, results.asset.glbSha256);
      await close(page);
      const warm = await open(page);
      assert(cold.preview !== null && warm.preview !== null);
      assert(!warm.resources.some(r => r.path.endsWith(".glb")));
      await close(page);
      results.loads.push({ profile, i, hash, launcher, cold, warm });
      console.log(profile, i, cold.ready, warm.ready);
      save();
      await page.close();
    }
  }
  const page = await visit();
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 20; i++) {
    await open(page);
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => window.sample.frames.length);
    await page.waitForTimeout(200);
    const sample = await page.evaluate(() => window.sample);
    assert.equal(sample.frames.length, before);
    assert.equal(sample.live, 1);
    await close(page);
    await cdp.send("HeapProfiler.collectGarbage");
    const counters = await cdp.send("Memory.getDOMCounters");
    results.cycles.push({ i, ...sample.last, counters, liveAfter: await page.evaluate(() => window.sample.live) });
    save();
  }
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .filter(r => r.name.endsWith(".glb")).length), 1);
  await open(page);
  await motion(page, 1440, 900);
  await motion(page, 1280, 720);
  await page.close();
  const small = await visit(2);
  await open(small);
  await motion(small, 360, 780);
  await small.close();
  assert.deepEqual(results.errors, []);
} finally {
  save();
  await browser.close();
}
