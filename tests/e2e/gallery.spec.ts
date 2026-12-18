import { expect, test } from "@playwright/test";

const url = "http://127.0.0.1:4174/";
test.use({ locale: "ru", colorScheme: "light" });

test("демокаталог, адаптивность, сохранение темы и языка, 200%", async ({ page }) => {
  await page.goto(url);
  await expect(page.locator(".card")).toHaveCount(40);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByTitle("Dark mode").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expect(page).toHaveTitle(/Models/);
  await expect(page.locator(".card").first()).toHaveAccessibleName(/Open in 3D, Camp lantern, v001, .* triangles/);
  await expect(page.locator(".card").nth(12)).toContainText("v002");
  await page.getByRole("combobox").selectOption("count");
  for (const [width, columns] of [[320,1],[359,1],[360,2],[780,2],[781,3],[1080,3],[1081,4],[1549,4],[1550,5]]) {
    await page.setViewportSize({ width, height: 768 });
    for (const zoom of [100,200]) {
      await page.evaluate(percent => document.documentElement.style.fontSize = percent + "%", zoom);
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        cols: getComputedStyle(document.querySelector(".cards")!).gridTemplateColumns.split(" ").length,
      }));
      expect(layout.width).toBe(width);
      if (zoom === 100) expect(layout.cols).toBe(columns);
      if (width === 360 && zoom === 200) expect(layout.cols).toBe(1);
    }
  }
});

test("ввод IME, поиск на двух языках, категория, очистка, сброс и язык", async ({ page }) => {
  await page.goto(url);
  const search = page.getByRole("searchbox");
  await page.getByRole("button", { name: "Природа" }).click();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.dispatchEvent("compositionstart");
  await search.fill("нет");
  await page.waitForTimeout(200);
  await expect(page.locator(".card")).toHaveCount(40);
  await search.dispatchEvent("compositionend");
  await expect(page.getByRole("heading", { name: "Ничего не найдено" })).toBeVisible();
  await page.getByTitle("Очистить поиск").click();
  await expect(search).toBeFocused();
  await expect(page.getByText("Природа", { exact: true })).toHaveAttribute("aria-pressed", "true");
  await search.fill("природа test");
  await search.press("Enter");
  await page.getByRole("combobox").selectOption("name");
  await page.getByText("Показать ещё").click();
  await expect(page.locator(".card").nth(40)).toBeFocused();
  await page.getByText("EN", { exact: true }).click();
  await expect(search).toHaveValue("природа test");
  await expect(page.locator(".card")).toHaveCount(80);
  await expect(page.getByRole("combobox")).toHaveValue("name");
  await expect(page.getByText("Nature", { exact: true })).toHaveAttribute("aria-pressed", "true");
  await search.fill("ЕЛЬ spruce");
  await expect(page.locator(".card").first()).toContainText("Forest spruce");
  await search.fill("lantern");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(page.locator(".total")).toContainText("500 models");
});

test("порции до 500, исходный DOM сохраняется, только PNG до открытия", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", req => requests.push(req.url()));
  await page.goto(url);
  const cards = page.locator(".card");
  await expect(cards).toHaveCount(40);
  const first = await cards.first().elementHandle();
  await expect(cards.first().locator("img")).toHaveAttribute("loading", "eager");
  await expect(cards.last().locator("img")).toHaveAttribute("loading", "lazy");
  await expect(cards.last().locator("img")).toHaveAttribute("decoding", "async");
  expect(requests.filter(u => u.endsWith(".png")).length).toBeLessThan(40);
  for (let offset = 40; offset < 500; offset += 40) {
    await page.locator(".more").click();
    await expect(cards.nth(offset)).toBeFocused();
    await expect(cards).toHaveCount(Math.min(500, offset + 40));
  }
  expect(await first.evaluate(e => e.isConnected)).toBe(true);
  await expect(page.locator(".more, canvas")).toHaveCount(0);
  expect(requests.some(u => u.endsWith(".glb"))).toBe(false);
  expect(new Set(await cards.evaluateAll(els => els.map(e => e.querySelector("img")!.src))).size).toBe(500);
});

test("переход через границу выдачи и возврат к инициатору", async ({ page }) => {
  await page.goto(url);
  await page.getByText("Природа", { exact: true }).click();
  await page.getByRole("combobox").selectOption("count");
  const open = page.locator(".card").last();
  await open.focus();
  const before = await page.evaluate(() => scrollY);
  const name = await open.locator(".name > span").innerText();
  await open.press("Space");
  const ready = page.locator('[data-state="ready"]');
  await expect(ready).toBeVisible();
  await expect(page.locator("h2")).toHaveText(name);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".viewer-heading")).toContainText("41 из 125");
  await expect(ready).toBeVisible();
  await page.getByTitle("Предыдущая модель").click();
  await expect(page.locator("h2")).toHaveText(name);
  await expect(ready).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
  await expect(page.locator(".card")).toHaveCount(40);
});

test("устаревший перевод, отказ PNG и доступная исходная запись", async ({ page }) => {
  await page.route("**/translations.json", async r => {
    const json = await (await r.fetch()).json();
    json.assets[0].assetSha256 = "0".repeat(64);
    await r.fulfill({ json });
  });
  await page.route("**/demo-prop-0.png", r => r.abort());
  await page.goto(url);
  await page.getByText("EN", { exact: true }).click();
  await expect(page.locator(".warning")).toContainText("Translation unavailable");
  const card = page.locator(".card").first();
  await expect(card).toContainText("Походный фонарь");
  await expect(card).toContainText("Preview unavailable");
  await card.click();
  await expect(page.locator("dialog")).toContainText("Translation unavailable");
  await expect(page.locator('[data-state="ready"]')).toBeVisible();
});

test("запрет хранилища, локаль браузера и переключатели до новой загрузки", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("denied"); } });
  });
  await page.goto(url);
  await expect(page.getByRole("searchbox")).toHaveAccessibleName("Поиск моделей");
  await page.getByText("EN", { exact: true }).click();
  await page.getByTitle("Dark mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expect(page.getByRole("searchbox")).toHaveAccessibleName("Search models");
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveAccessibleName("Поиск моделей");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
});

test("ошибка повтора версии и восстановление после загрузки индекса", async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/index.json", async r => {
    const json = await (await r.fetch()).json();
    json.assets.push(json.assets[0]);
    await waiting;
    await r.fulfill({ json });
  }, { times: 1 });
  await page.goto(url);
  await expect(page.locator(".skeleton")).toBeVisible();
  await expect(page.getByText("Загружаем каталог…")).toBeVisible();
  release();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Каталог недоступен");
  await page.getByRole("button", { name: "Повторить" }).press("Enter");
  await expect(page.locator(".card")).toHaveCount(40);
});

test("все формы демо открываются, 3D-код запрашивается только по действию", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", r => { if (r.resourceType() === "script") scripts.push(r.url()); });
  await page.goto(url);
  const cards = page.locator(".card");
  await expect(cards).toHaveCount(40);
  const before = new Set(scripts);
  const previews = new Set<string>();
  const index = await (await page.request.get(url + "catalog/index.json")).json();
  const { assets } = index;
  for (let i = 0; i < 12; i++) {
    const response = page.waitForResponse("**" + assets[i].glb);
    if (i === 0) await cards.first().click();
    else await page.getByTitle("Следующая модель").click();
    expect((await response).status()).toBe(200);
    await expect(page.locator('[data-state="ready"]')).toBeVisible();
    await expect(page.locator("h2")).toHaveText(assets[i].title);
    previews.add(assets[i].previewSha256);
  }
  expect(previews.size).toBe(12);
  const three = await page.evaluate(async () => {
    const urls = performance.getEntriesByType("resource").map(e => e.name).filter(s => s.endsWith(".js"));
    return (await Promise.all(urls.map(async src =>
      (await (await fetch(src)).text()).includes("WebGLRenderer") ? src : null))).filter(Boolean);
  });
  expect(three.length).toBeGreaterThan(0);
  for (const src of three) expect(before.has(src!)).toBe(false);
});
