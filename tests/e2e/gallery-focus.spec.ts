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
          return el.scrollWidth === el.clientWidth && h.scrollHeight === h.clientHeight &&
            h.scrollWidth === h.clientWidth && h.getBoundingClientRect().top >= el.getBoundingClientRect().top;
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
    await page.goto(demo);
    await page.getByText(lang.toUpperCase(), { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", theme);
    const cactus = page.locator(".card").nth(13);
    const title = page.locator("#asset-title");
    const longTitle = await cactus.locator(".name > span").innerText();
    const shortTitle = await page.locator(".card").nth(12).locator(".name > span").innerText();
    const viewport = page.locator(".viewport");
    const dialog = page.locator("dialog");

    for (const [width, height] of [[780,360],[779,359],[781,361],[360,780],[320,560]]) {
      await page.setViewportSize({ width, height });
      for (const scale of [100, 200]) {
        await page.evaluate(value => { document.documentElement.style.fontSize = `${value}%`; }, scale);
        await cactus.press("Enter");
        for (const [index, expectedTitle] of [longTitle, shortTitle, longTitle].entries()) {
          await expect(title).toHaveText(expectedTitle);
          await expect(viewport).toHaveAttribute("data-state", "ready");
          const frame = await viewport.evaluate(scene => {
            const panel = scene.closest(".viewer-container")!;
            const bounds = panel.getBoundingClientRect();
            const box = scene.querySelector("canvas")!.getBoundingClientRect();
            const heading = panel.querySelector("h2")!;
            const name = heading.getBoundingClientRect();
            return {
              scroll: panel.scrollTop,
              height: box.height,
              bottomGap: bounds.bottom - box.bottom,
              titleVisible: name.top >= bounds.top && name.bottom <= box.top &&
                heading.scrollHeight === heading.clientHeight && heading.scrollWidth === heading.clientWidth,
              canvasVisible: [box.top + 1, box.bottom - 1].every(y =>
                scene.contains(document.elementFromPoint(box.left + box.width / 2, y))),
            };
          });
          const label = `${width}×${height} ${scale}% · ${index}`;
          expect.soft(frame.height, label).toBeGreaterThan(0);
          expect.soft(frame.bottomGap, label).toBeGreaterThanOrEqual(-0.5);
          expect.soft(frame, label).toMatchObject({ scroll: 0, titleVisible: true, canvasVisible: true });
          if (index < 2) await page.keyboard.press(index === 0 ? "ArrowLeft" : "ArrowRight");
        }
        const close = dialog.locator(".viewer-nav button").last();
        await expect(close).toBeFocused();
        expect(await focusedBox(page)).toMatchObject({ hit: true, outline: "2px" });
        await page.keyboard.press("Tab");
        await expect(viewport).toBeFocused();
        expect(await focusedBox(page)).toMatchObject({ hit: true, outline: "2px" });
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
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
