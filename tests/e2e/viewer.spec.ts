import { expect, test, type Page } from "@playwright/test";
import { fixture } from "../fixture.ts";
import { image, sha } from "../synthetic.ts";

async function stand(page: Page, count = 1, broken = false, missing = false) {
  const bodies = [broken ? Buffer.from("error") : fixture().bytes(), fixture(false, 3).bytes()];
  const assets = bodies.slice(0, count).map((data, i) => ({
    id: "sample-" + i, version: "v001", title: "Образец " + i, description: "Тест", category: "crate",
    attribution: "Test", license: null, assetSha256: sha("asset" + i), glbSha256: sha(data),
    glb: `/catalog/sample-${i}/v001/sample-${i}.glb`, preview: `/catalog/sample-${i}/v001/sample-${i}.png`,
    bytes: data.length, triangles: 2 - i, previewSha256: sha(image()),
  }));
  const glbs: string[] = [];
  const urls: string[] = [];
  page.on("request", r => {
    urls.push(r.url());
    if (r.url().endsWith(".glb")) glbs.push(r.url());
  });
  await page.route("**/catalog/index.json", r => r.fulfill({ json: { buildId: sha("build"), assets } }));
  await page.route("**/*.png", r => missing ? r.abort() : r.fulfill({ body: image(), contentType: "image/png" }));
  await page.route("**/*.glb", r => r.fulfill({ body: bodies[+r.request().url().includes("sample-1")] }));
  await page.addInitScript(() => {
    localStorage.setItem("assetlab-lang", "ru");
    document.addEventListener("assetlab-frame", e => {
      document.documentElement.dataset.frame = JSON.stringify((e as CustomEvent).detail);
    });
  });
  await page.goto("/");
  const open = page.locator(".card").first();
  await expect(open).toBeVisible();
  expect(glbs).toEqual([]);
  return { open, glbs, bodies, urls };
}
const ready = (page: Page) => expect(page.locator(".viewport")).toHaveAttribute("data-state", "ready");
const frame = (page: Page) => page.evaluate(() => JSON.parse(document.documentElement.dataset.frame!));

test("камера, переключение, сведения и фокус", async ({ page }) => {
  const { open } = await stand(page, 2);
  await open.focus();
  await page.keyboard.press("Enter");
  await ready(page);
  await expect(page.getByTitle("Закрыть")).toBeFocused();
  await page.locator(".viewport").focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("+");
  await expect.poll(() => frame(page)).toMatchObject({ azimuth: 22, zoom: 1.18 });
  await page.getByTitle("Сетка").click();
  await page.getByTitle("Сбросить").click();
  await expect.poll(() => frame(page)).toMatchObject({ azimuth: 32, zoom: 1, wire: true });
  await page.keyboard.press("ArrowLeft");
  await ready(page);
  await expect(page.locator("h2")).toHaveText("Образец 1");
  await expect(page.getByTitle("Сбросить")).toBeFocused();
  await expect.poll(() => frame(page)).toMatchObject({ wire: false, zoom: 1 });
  await page.getByTitle("Следующая модель").click();
  await ready(page);
  await expect(page.locator("h2")).toHaveText("Образец 0");
  await page.locator("summary").click();
  await expect(page.getByText("Не указана")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByTitle("Предыдущая модель")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("summary")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

for (const language of ["ru", "en"]) {
  for (const theme of ["light", "dark"]) {
    test(`сведения без горизонтальной прокрутки · ${language} · ${theme}`, async ({ page }) => {
      const { open } = await stand(page);
      await page.getByText(language.toUpperCase(), { exact: true }).click();
      await page.locator(".preferences > div").nth(1).locator("button").nth(theme === "light" ? 0 : 1).click();
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.locator("html")).toHaveAttribute("data-mode", theme);
      await open.press("Enter");
      await ready(page);
      const summary = page.locator("summary");
      const container = page.locator(".viewer-container");
      const fields = container.locator("dt, dd");
      for (const [width, height, scale] of [
        [320, 560, 200], [320, 560, 100], [360, 780, 200],
        [521, 660, 200], [780, 360, 100], [1440, 900, 100],
      ]) {
        await test.step(`${width}×${height} · ${scale}%`, async () => {
          await page.setViewportSize({ width, height });
          await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, scale);
          await summary.focus();
          for (const expanded of [true, false]) {
            await page.keyboard.press("Enter");
            await expect(container.locator("details")).toHaveJSProperty("open", expanded);
            await expect(fields.filter({ visible: true })).toHaveCount(expanded ? 10 : 0);
            await page.keyboard.press("Tab");
            await expect(container.locator("button:enabled").first()).toBeFocused();
            await page.keyboard.press("Shift+Tab");
            await expect(summary).toBeFocused();
            if (expanded && width === 320 && scale === 200) {
              await container.locator("dd").last().scrollIntoViewIfNeeded();
              await expect(summary).toBeFocused();
              const frame = await summary.evaluate(el => {
                const { outlineOffset, outlineWidth } = getComputedStyle(el);
                const offset = parseFloat(outlineOffset) + parseFloat(outlineWidth);
                const nav = document.querySelector(".viewer-nav")!.getBoundingClientRect();
                const box = el.getBoundingClientRect();
                const panel = el.closest(".viewer-container")!.getBoundingClientRect();
                return { offset, visible: box.top - offset >= nav.bottom && box.bottom + offset <= panel.bottom
                  && box.left - offset >= panel.left && box.right + offset <= panel.right };
              });
              expect(frame).toEqual({ offset: 4, visible: true });
            }
            const { clientWidth, scrollWidth, scrollLeft } = await container.evaluate(
              ({ clientWidth, scrollWidth, scrollLeft }) => ({ clientWidth, scrollWidth, scrollLeft }),
            );
            expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
            expect(scrollLeft).toBe(0);
          }
        });
      }
      await page.keyboard.press("Escape");
      await expect(open).toBeFocused();
    });
  }
}

test("нет WebGL2 и превью, EN, тема, 320px и текст 200%", async ({ page }) => {
  const { glbs, open } = await stand(page, 1, false, true);
  await page.evaluate(() => Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }));
  await page.getByText("EN", { exact: true }).click();
  await page.getByTitle("Dark mode").click();
  await page.setViewportSize({ width: 320, height: 560 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await open.click();
  await expect(page.locator("dialog").getByRole("alert")).toContainText("3D unavailable");
  await expect(page.locator("dialog").getByText("Preview unavailable")).toBeVisible();
  await expect(page.getByTitle("Previous model")).toBeDisabled();
  await expect(page.getByTitle("Reset")).toBeDisabled();
  expect(glbs).toHaveLength(0);
  expect(await page.locator(".viewer-container").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.getByTitle("Close").click();
  await expect(open).toBeFocused();
});

test("повреждённый GLB с верным хешем", async ({ page }) => {
  const { open } = await stand(page, 1, true);
  await open.click();
  await expect(page.locator("dialog").getByRole("alert")).toContainText("Не удалось открыть модель");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("сеть, несовпадение SHA того же размера, повтор, потеря контекста", async ({ page }) => {
  const { open, bodies, glbs } = await stand(page);
  await page.route("**/*.glb", r => r.fulfill({ body: Buffer.alloc(bodies[0].length) }), { times: 1 });
  await page.route("**/*.glb", r => r.abort(), { times: 1 });
  await open.click();
  for (let i = 0; i < 2; i++) {
    await expect(page.locator("dialog").getByRole("alert")).toContainText("Не удалось открыть модель");
    await expect(page.locator("canvas")).toHaveCount(0);
    await page.getByText("Повторить").click();
  }
  await ready(page);
  await page.locator("canvas").evaluate(c => (c as HTMLCanvasElement).getContext("webgl2")!
    .getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.locator("dialog").getByRole("alert")).toContainText("Потеряно");
  await page.getByText("Повторить").click();
  await ready(page);
  expect(glbs).toHaveLength(3);
});

test("закрытие и смена до ответа, запоздавшие байты", async ({ page }) => {
  const { open } = await stand(page, 2);
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/sample-0.glb", async r => { await delayed; await r.fallback(); });
  for (const title of ["Закрыть", "Следующая модель"]) {
    const loading = page.waitForRequest("**/sample-0.glb");
    await open.click();
    await loading;
    await expect(page.locator(".viewer-stage img")).toBeVisible();
    await page.getByTitle(title).click();
  }
  await ready(page);
  release();
  await expect(page.locator("h2")).toHaveText("Образец 1");
  await expect(page.locator("canvas")).toHaveCount(1);
});

for (const mode of ["native", "missing", "reject"]) {
  test("fullscreen " + mode + " и возврат", async ({ page }) => {
    const { open } = await stand(page);
    if (mode !== "native") await page.evaluate(mode => {
      Object.defineProperty(Element.prototype, "requestFullscreen", {
        value: mode === "missing" ? undefined : () => Promise.reject(new Error()),
      });
    }, mode);
    await page.evaluate(() => { document.body.style.minHeight = "150vh"; scrollTo(0, 120); });
    await open.click();
    const before = await page.evaluate(() => scrollY);
    await page.getByTitle("На весь экран").click();
    await expect(page.getByTitle("Свернуть")).toBeVisible();
    expect(await page.evaluate(() => document.fullscreenElement?.className ?? null))
      .toBe(mode === "native" ? "viewer-container" : null);
    if (mode === "native") {
      await page.evaluate(() => document.exitFullscreen());
      await page.locator("dialog").evaluate(d => d.dispatchEvent(new Event("cancel", { cancelable: true })))
        .then(result => expect(result).toBe(false));
    } else await page.keyboard.press("Escape");
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await expect(page.getByTitle("На весь экран")).toBeFocused();
    if (mode === "reject") await open.evaluate(e => e.remove());
    await page.keyboard.press("Escape");
    await expect(mode === "reject" ? page.locator("h1") : open).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(before);
  });
}

test("системный выход до cancel, отказ выхода, крест в fullscreen", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await expect(page.locator(".viewer-container:fullscreen")).toHaveCount(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true, value: () => Promise.reject(new Error("отказ")),
    });
  });
  await page.getByTitle("Свернуть").click();
  await expect(page.locator(".viewer-container:fullscreen")).toHaveCount(1);
  await page.evaluate(async () => {
    Reflect.deleteProperty(document, "exitFullscreen");
    const changed = new Promise(resolve => document.addEventListener("fullscreenchange", resolve, { once: true }));
    await document.exitFullscreen();
    await changed;
  });
  expect(await page.locator("dialog").evaluate(d => d.dispatchEvent(new Event("cancel", { cancelable: true })))).toBe(false);
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.getByTitle("На весь экран").click();
  await expect(page.locator(".viewer-container:fullscreen")).toHaveCount(1);
  await page.getByTitle("Закрыть").click();
  await expect(page.locator(":fullscreen")).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("выполняющийся запрос и поздний отказ после закрытия", async ({ page }) => {
  const { open } = await stand(page);
  await page.evaluate(() => {
    let count = 0;
    Element.prototype.requestFullscreen = () => new Promise((_, reject) => {
      document.body.dataset.calls = String(++count);
      document.addEventListener("finish-test", () => reject(new Error("отказ")), { once: true });
    });
  });
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").dblclick();
  await expect(page.locator("body")).toHaveAttribute("data-calls", "1");
  await page.getByTitle("Закрыть").click();
  await expect(open).toBeFocused();
  await open.click();
  await page.evaluate(() => document.dispatchEvent(new Event("finish-test")));
  await ready(page);
  await expect(page.locator("dialog")).toHaveAttribute("data-mode-view", "normal");
});

test("Escape передан диалогу при активном fullscreen, автоповтор и второй Escape", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await expect(page.locator(".viewer-container:fullscreen")).toHaveCount(1);
  await page.locator(".viewport").focus();
  await page.keyboard.down("Escape");
  await expect(page.locator(":fullscreen")).toHaveCount(0);
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("системный выход без keydown и cancel, новое нажатие закрывает", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await expect(page.getByTitle("Свернуть")).toBeVisible();
  await page.locator(".viewport").focus();
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("сворачивание кнопкой не поглощает следующий запрос закрытия без keydown", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await page.getByTitle("Свернуть").click();
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.locator("dialog").evaluate(d => (d as HTMLDialogElement).requestClose());
  await expect(open).toBeFocused();
});

test("системный выход → keyup → поздний cancel не закрывает тем же нажатием", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await expect(page.getByTitle("Свернуть")).toBeVisible();
  await page.evaluate(async () => {
    const changed = new Promise(resolve => document.addEventListener("fullscreenchange", resolve, { once: true }));
    await document.exitFullscreen();
    await changed;
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    document.querySelector("dialog")!.requestClose();
  });
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("единственный FOV, вращение, resize, масштаб и сброс", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  const first = await frame(page);
  expect(first.fov).toBe(30);
  await page.locator(".viewport").focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => frame(page)).toMatchObject({ azimuth: 42, distance: first.distance });
  await page.keyboard.press("+");
  await expect.poll(() => frame(page)).toMatchObject({ zoom: 1.18, distance: first.distance });
  await page.setViewportSize({ width: 320, height: 1200 });
  await expect.poll(async () => (await frame(page)).distance).not.toBe(first.distance);
  await page.getByTitle("Сбросить").click();
  await expect.poll(() => frame(page)).toMatchObject({ fov: 30, azimuth: 32, zoom: 1 });
});

test("системный выход без клавиш не блокирует дальнейшие запросы", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await expect(page.getByTitle("Свернуть")).toBeVisible();
  await page.clock.install();
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.clock.runFor(500);
  await page.locator("dialog").evaluate(d => (d as HTMLDialogElement).requestClose());
  await expect(open).toBeFocused();
});

test("Escape на сцене после поворота и масштаба, выделение текста и повторное открытие", async ({ page }) => {
  const { open } = await stand(page);
  await page.evaluate(() => history.replaceState(null, "", "?fov=40"));
  await open.click();
  await ready(page);
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 116, y - 60);
  await page.mouse.up();
  await page.mouse.wheel(0, -100);
  await expect.poll(() => frame(page)).toMatchObject({ fov: 30, azimuth: 90, elevation: -8 });
  await expect.poll(async () => (await frame(page)).zoom).toBeGreaterThan(1);
  await canvas.evaluate(el => { el.tabIndex = -1; el.focus(); });
  await expect(canvas).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await open.click();
  await ready(page);
  await page.locator(".viewer-info p").first().evaluate(el => getSelection()!.selectAllChildren(el));
  expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(false);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

for (const phase of ["keydown", "keyup"]) {
  test("только " + phase + " без штатного cancel", async ({ page }) => {
    const { open } = await stand(page);
    await page.evaluate(() => Object.defineProperty(Element.prototype, "requestFullscreen", { value: undefined }));
    await open.click();
    await ready(page);
    await page.getByTitle("На весь экран").click();
    await page.getByTitle("Свернуть").waitFor();
    await page.getByTitle("Сетка").focus();
    await page.evaluate(phase => document.dispatchEvent(new KeyboardEvent(phase, { code: "Escape" })), phase);
    await expect(page.getByTitle("На весь экран")).toBeFocused();
    await page.evaluate(() => {
      document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
      document.querySelector("dialog")!.requestClose();
    });
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await open.click();
    await ready(page);
    await page.evaluate(phase => document.dispatchEvent(new KeyboardEvent(phase, { key: "Escape" })), phase);
    await expect(open).toBeFocused();
  });
}

test("публичный экспорт без свободной диагностики", async ({ request }) => {
  for (const path of ["/escape", "/escape.js"]) expect((await request.get(path)).status()).toBe(404);
  expect(await (await request.get("/")).text()).not.toContain("escape.js");
});

test("браузер скрыл keydown при системном выходе, отпускание после долгого удержания", async ({ page }) => {
  const { open } = await stand(page);
  await open.click();
  await ready(page);
  await page.getByTitle("На весь экран").click();
  await page.getByTitle("Свернуть").waitFor();
  await page.clock.install();
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByTitle("На весь экран")).toBeFocused();
  await page.clock.runFor(650);
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" })));
  await page.clock.runFor(100);
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});
