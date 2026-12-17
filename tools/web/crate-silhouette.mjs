// Контроль Q для wooden-crate-a/v001 в локальной сборке TASK-007.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

function bounds(alpha, width) {
  let left = width, right = -1;
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] < 160) continue;
    left = Math.min(left, i % width);
    right = Math.max(right, i % width);
  }
  assert(right >= left, "Пустой силуэт");
  return { left, right, width: right - left + 1 };
}

assert.deepEqual(bounds([159, 160, 0, 0, 0, 0, 0, 255], 4), { left: 1, right: 3, width: 3 });
assert.throws(() => bounds([0, 159], 2), /Пустой силуэт/);

const dir = "work/task-007-fix-03";
mkdirSync(dir + "/shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => {
    document.addEventListener("assetlab-frame", ({ target: canvas, detail }) => {
      const { width, height } = canvas;
      if (width !== 414 && width !== 155) return;
      const gl = canvas.getContext("webgl2");
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      window.control = { width, height, detail, alpha: Array.from(pixels.filter((_, i) => i % 4 === 3)) };
    });
  });
  await page.goto("http://127.0.0.1:" + (process.env.PORT ?? 3001) + "/");
  const { buildId, assets } = await page.evaluate(async () => (await fetch("/catalog/index.json")).json());
  assert.equal(assets.length, 1);
  assert.equal(assets[0].glbSha256, "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16");
  await page.locator(".launcher").click();
  await page.locator('[data-state="ready"]').waitFor();
  await page.addStyleTag({ content: `
    .viewer { width: auto; margin: 0; }
    .viewer-container { width: var(--w); }
    .viewer-stage { height: var(--h); }
  ` });
  const scene = page.locator(".viewport");
  const frames = [];
  for (const [w, h, target] of [[414, 259, 256], [155, 97, 96]]) {
    await page.evaluate(([w, h]) => {
      document.documentElement.style.setProperty("--w", w + "px");
      document.documentElement.style.setProperty("--h", h + "px");
    }, [w, h]);
    const attempts = [];
    let zoom = 1;
    for (let i = 0; i < 7; i++) {
      await page.waitForFunction(([w, h]) => window.control?.width === w && window.control.height === h, [w, h]);
      await scene.evaluate((el, zoom) => {
        const deltaY = -Math.log(zoom / window.control.detail.zoom) / .002;
        if (deltaY) el.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
      }, zoom);
      await page.waitForFunction(z => Math.abs(window.control.detail.zoom - z) < 1e-6, zoom);
      const { alpha, detail } = await page.evaluate(() => window.control);
      assert.deepEqual([detail.azimuth, detail.elevation, detail.fov], [32, 22, 30]);
      const box = bounds(alpha, w);
      attempts.push({ zoom: detail.zoom, ...box });
      if (box.width === target) break;
      zoom = detail.zoom * target / box.width;
    }
    assert.equal(attempts.at(-1).width, target);
    const path = dir + "/shots/" + target + ".png";
    const bytes = await scene.screenshot({ path });
    const png = PNG.sync.read(bytes);
    assert.deepEqual([png.width, png.height], [w, h]);
    const { alpha, detail } = await page.evaluate(() => window.control);
    assert.equal(bounds(alpha, w).width, target);
    frames.push({ path, w, h, target, attempts, detail, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  writeFileSync(dir + "/silhouette.json", JSON.stringify({ buildId, frames }, null, 2));
} finally {
  await browser.close();
}
