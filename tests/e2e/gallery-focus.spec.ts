import { expect, test, type Page } from "@playwright/test";

const demo = "http://127.0.0.1:4174/";
test.use({ locale: "ru", colorScheme: "light" });

for (const exit of ["Escape", "крест"]) {
  for (const late of [false, true]) {
    test(`R008-01 · ${exit} ${late ? "после" : "до"} поиска`, async ({ page }) => {
      await page.goto(demo);
      const cards = page.locator(".card");
      const search = page.getByRole("searchbox");
      await expect(cards).toHaveCount(40);
      // Управляем временем поиска независимо от скорости загрузки 3D и машины CI.
      await page.clock.install({ time: new Date(2026, 0, 1) });
      await page.clock.pauseAt(new Date(2026, 0, 1, 0, 1));
      for (const [query, total, redirect] of [
        ["zzzz", 0, false], ["spruce", 42, false], ["lantern", 42, false], ["spruce", 42, true],
      ] as const) {
        await search.fill(query);
        await page.clock.runFor(50);
        await cards.first().press("Enter");
        await expect(page.locator("#asset-title")).toHaveText("Походный фонарь");
        const finishSearch = async () => {
          await page.clock.runFor(100);
          await expect(page.locator(".total > [aria-hidden]")).toHaveText(String(total));
        };
        if (late) {
          await finishSearch();
          await page.keyboard.press("ArrowRight");
          await expect(page.locator("#asset-title")).toHaveText("Колючий кактус");
          await expect(page.locator(".viewer-heading")).toContainText("2 из 500");
        }
        if (exit === "Escape") await page.keyboard.press("Escape");
        else await page.getByTitle("Закрыть").press("Enter");
        await expect(page.locator("dialog")).toHaveCount(0);
        if (redirect) await page.keyboard.press("/");
        await page.clock.runFor(32);
        if (!late && !redirect) await expect(cards.first()).toBeFocused();
        if (!late) await finishSearch();
        await page.clock.runFor(32);
        await expect(search).toHaveValue(query);
        const target = redirect ? search : query === "lantern" ? cards.first() : page.locator("h1");
        expect.soft(await target.evaluate(e => e === document.activeElement), query).toBe(true);
        await search.fill("");
        await search.press("Enter");
        await expect(page.locator(".total > [aria-hidden]")).toHaveText("500");
      }
    });
  }
}

// Проверяем рамку и попадание в элемент, включая края, а не только наличие в DOM.
async function focusedBox(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement!;
    const box = active.getBoundingClientRect();
    const css = getComputedStyle(active);
    const ring = Math.max(0, parseFloat(css.outlineOffset) + parseFloat(css.outlineWidth));
    const panel = document.querySelector(".viewer-container")!.getBoundingClientRect();
    const nav = document.querySelector(".viewer-nav")!.getBoundingClientRect();
    const title = document.querySelector(".viewer-heading")!;
    const top = active.closest(".viewer-nav") ? panel.top :
      getComputedStyle(title).position === "sticky" ? title.getBoundingClientRect().bottom : nav.bottom;
    const gap = Math.min(box.top - top, panel.bottom - box.bottom, box.left - panel.left, panel.right - box.right) - ring;
    const hit = [box.top + 2, box.bottom - 2].every(y =>
      active.contains(document.elementFromPoint(box.left + box.width / 2, y)));
    return { name: active.getAttribute("aria-label") || active.tagName, gap, hit, outline: css.outlineWidth };
  });
}

for (const lang of ["ru", "en"]) for (const theme of ["light", "dark"] as const) {
  test(`R008-02 · длинное название · ${lang} ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(demo);
    await page.getByText(lang.toUpperCase(), { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", theme);
    const cactus = page.locator(".card").nth(13);
    const title = await cactus.locator(".name > span").innerText();
    expect(title).toMatch(/зимнего сада|winter garden/);
    for (const [width, height] of [[521,651],[540,675],[520,651],[521,650],[768,1024]]) {
      for (const zoom of [200, 100]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(z => document.documentElement.style.fontSize = z + "%", zoom);
        await page.locator(".card").nth(12).focus();
        await page.keyboard.press("Tab");
        await expect(cactus).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.locator('[data-state="ready"]')).toBeVisible();
        await expect(page.locator("#asset-title")).toHaveText(title);
        const panel = page.locator(".viewer-container");
        expect(await panel.evaluate(el => {
          const h = el.querySelector("h2")!;
          const titleFits = el.hasAttribute("data-compact") || h.scrollWidth === h.clientWidth;
          return el.scrollWidth === el.clientWidth && h.scrollHeight === h.clientHeight &&
            titleFits && h.getBoundingClientRect().top >= el.getBoundingClientRect().top;
        })).toBe(true);
        const controls = page.locator("dialog button:enabled, dialog .viewport, dialog summary");
        const initial = await panel.evaluate(el => {
          const scene = el.querySelector(".viewport")!.getBoundingClientRect();
          return el.getBoundingClientRect().bottom - scene.bottom;
        });
        expect.soft(initial, `${width}×${height} ${zoom}% при открытии`).toBeGreaterThanOrEqual(-0.5);
        const checks = [await focusedBox(page)];
        for (const [key, indices] of [
          ["Tab", [3,4,5,6,7,8,9]], ["Shift+Tab", [8,7,6,5,4,3,2,1,0]],
        ] as const) {
          for (const index of indices) {
            await page.keyboard.press(key);
            await expect(controls.nth(index)).toBeFocused();
            checks.push(await focusedBox(page));
          }
          if (key === "Tab") {
            await page.keyboard.press("Enter");
            const last = page.locator("dd").last();
            await last.scrollIntoViewIfNeeded();
            await expect(last).toBeInViewport({ ratio: 0.99 });
            await expect(controls.nth(2)).toBeInViewport({ ratio: 0.99 });
            checks.push(await focusedBox(page));
          }
        }
        const hidden = checks.filter(row => row.gap < -0.5 || !row.hit || row.outline !== "2px");
        expect.soft(hidden, `${width}×${height} ${zoom}%`).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog")).toHaveCount(0);
        await expect(cactus).toBeFocused();
      }
    }
  });

  test(`R008-02 · первый кадр в низком окне · ${lang} ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript(() => {
      document.addEventListener("assetlab-frame", event => {
        if (!(event.target instanceof HTMLCanvasElement)) return;
        const canvas = event.target;
        const scene = canvas.parentElement!;
        const frame = (event as CustomEvent).detail;
        scene.dataset.frame = JSON.stringify(frame);
        if (canvas.dataset.firstFrame) return;
        const panel = canvas.closest(".viewer-container")!;
        const bounds = panel.getBoundingClientRect();
        const box = canvas.getBoundingClientRect();
        const close = panel.querySelector(".viewer-nav button:last-child")!.getBoundingClientRect();
        canvas.dataset.firstFrame = JSON.stringify({
          scroll: panel.scrollTop, height: box.height, bottomGap: bounds.bottom - box.bottom,
          closeVisible: close.top >= bounds.top && close.bottom <= box.top && close.right <= bounds.right,
          sceneVisible: [box.top + 1, box.bottom - 1].every(y =>
            scene.contains(document.elementFromPoint(box.left + box.width / 2, y))),
          fov: frame.fov,
        });
      });
    });
    const cactus = page.locator(".card").nth(13);
    const viewport = page.locator(".viewport");
    const dialog = page.getByRole("dialog");
    const close = dialog.locator(".viewer-nav button").last();
    const heading = dialog.locator("#asset-title");
    const panel = dialog.locator(".viewer-container");

    const stressTitle = lang === "ru"
      ? "Колючий кактус в расписном терракотовом горшке с подставкой из кованого железа для оранжереи и зимнего сада загородного дома"
      : "Prickly cactus in a hand painted terracotta planter with a wrought iron stand for the conservatory and winter garden of a country house";
    for (const stress of [false, true]) {
      if (stress) await page.route("**/catalog/translations.json", async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.assets[13][lang].title = stressTitle;
        await route.fulfill({ response, json });
      });
      await page.goto(demo);
      await page.getByText(lang.toUpperCase(), { exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-mode", theme);
      const longTitle = await cactus.locator(".name > span").innerText();
      if (stress) expect(longTitle).toBe(stressTitle);
      const shortTitle = await page.locator(".card").nth(12).locator(".name > span").innerText();
      const sizes = stress ? [[780,360],[568,320],[320,560],[430,220]] :
        [[779,359],[780,360],[781,361],[568,320],[360,780],[320,560]];
      for (const [width, height] of sizes) for (const scale of stress ? [200] : [100, 200]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(value => { document.documentElement.style.fontSize = `${value}%`; }, scale);
        await cactus.press("Enter");
        for (const [index, expectedTitle] of [longTitle, shortTitle, longTitle].entries()) {
          await expect(dialog).toHaveAccessibleName(expectedTitle);
          await expect(viewport).toHaveAttribute("data-state", "ready");
          const frame = JSON.parse((await viewport.locator("canvas").getAttribute("data-first-frame"))!);
          const label = `${width}×${height} ${scale}% · ${stress ? "длинный перевод" : "демо"} · ${index}`;
          expect.soft(frame.height, label).toBeGreaterThanOrEqual(Math.min(169, height * 0.62));
          expect.soft(frame.bottomGap, label).toBeGreaterThanOrEqual(-0.5);
          expect.soft(frame, label).toMatchObject({ scroll: 0, closeVisible: true, sceneVisible: true, fov: 30 });
          if (index < 2) await page.keyboard.press(index === 0 ? "ArrowLeft" : "ArrowRight");
        }
        await expect(close).toBeFocused();
        expect(await focusedBox(page)).toMatchObject({ hit: true, outline: "2px" });
        await page.keyboard.press("Tab");
        await expect(viewport).toBeFocused();
        const focus = await focusedBox(page);
        expect.soft(focus).toMatchObject({ hit: true, outline: "2px" });
        expect.soft(focus.gap).toBeGreaterThanOrEqual(-0.5);
        if (stress) {
          await expect(panel).toHaveAttribute("data-compact", "");
          await expect(heading).toHaveCSS("text-overflow", "ellipsis");
          await page.keyboard.press("ArrowRight");
          await page.keyboard.press("+");
          await expect.poll(async () => JSON.parse((await viewport.getAttribute("data-frame"))!))
            .toMatchObject({ fov: 30, azimuth: 42, zoom: 1.18 });
          const summary = panel.locator("summary");
          const fullTitle = panel.locator("details").getByText(longTitle, { exact: true });
          await expect(fullTitle).toBeHidden();
          await summary.press("Enter");
          await fullTitle.scrollIntoViewIfNeeded();
          await expect(fullTitle).toBeInViewport();
          await expect(close).toBeInViewport({ ratio: 0.99 });
          if (width === 430) {
            await page.setViewportSize({ width: 1280, height: 1000 });
            await expect(panel).not.toHaveAttribute("data-compact", "");
            await expect(heading).toHaveCSS("white-space", "normal");
            await page.setViewportSize({ width, height });
            await expect(panel).toHaveAttribute("data-compact", "");
            await expect(summary).toBeFocused();
          }
        }
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog")).toHaveCount(0);
        await expect(cactus).toBeFocused();
      }
    }
  });
}

test("R008-03 · Tab и Shift+Tab по строкам до первой карточки", async ({ page }) => {
  await page.goto(demo);
  const search = page.getByRole("searchbox", { name: "Поиск моделей" });
  await expect(page.getByRole("combobox", { name: "Сортировка" })).toBeVisible();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("test");
  await search.press("Enter");
  const widths = [320,359,360,390,520,521,768,780,781,860,861,1080,1081,1440,1549,1550];
  for (const width of [...widths, 671,672,1503,1504]) {
    if (width === 671) await page.evaluate(() => document.documentElement.style.fontSize = "200%");
    await page.setViewportSize({ width, height: 900 });
    // Снимаем эталон по фактическим строкам уже отрисованного окна.
    const sequence = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const nodes = [...document.querySelectorAll<HTMLElement>(
        ".brand, .bar input, .bar button, .toolbar button, .toolbar select, .cards li:first-child button")];
      return nodes.sort((a,b) => {
        const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
        return x.bottom <= y.top || y.bottom <= x.top ? x.top - y.top : x.left - y.left;
      }).map(e => e.getAttribute("aria-label") || e.innerText);
    });
    await page.locator(".skip").focus();
    for (const key of ["Tab", "Shift+Tab"]) {
      const actual = [];
      const expected = key === "Tab" ? sequence : sequence.slice(0, -1).reverse();
      for (let i = 0; i < expected.length; i++) {
        await page.keyboard.press(key);
        actual.push(await page.evaluate(() => {
          const e = document.activeElement as HTMLElement;
          return e.getAttribute("aria-label") || e.innerText;
        }));
      }
      expect.soft(actual, width + " " + key).toEqual(expected);
    }
  }
  await page.getByRole("button", { name: "Очистить поиск" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
});
