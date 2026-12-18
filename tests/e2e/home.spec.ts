import { expect, test } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { appId, shell } from "../../tools/web/release.ts";

test.use({ locale: "ru" });

test("индекс, адаптивность, клавиатура и консоль", async ({ page, browser }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  const index = page.waitForResponse("**/catalog/index.json");
  await page.goto("/");
  const buildId = appId(shell);
  expect(await (await index).json()).toEqual({ buildId, assets: [] });
  await expect(page.getByRole("heading", { name: "Пока нет моделей" })).toBeVisible();
  await expect(page.getByTitle(buildId)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("home.png"), fullPage: true });
  await page.keyboard.press("Tab");
  await expect(page.getByText("К содержанию")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  expect(requests.every((url) => url.startsWith("http://127.0.0.1:4173/"))).toBe(true);
  expect(errors).toEqual([]);
  console.log(browser.version(), buildId);
});

test("ошибка индекса и повтор", async ({ page }) => {
  let requests = 0;
  await page.route("**/catalog/index.json", async (route) => {
    if (++requests === 1) await route.fulfill({ status: 503 });
    else await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Повторить" }).click();
  await expect(page.getByRole("heading", { name: "Пока нет моделей" })).toBeVisible();
});

test("404 и возврат", async ({ page }) => {
  expect((await page.goto("/missing"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
  await page.getByRole("link", { name: "К каталогу" }).click();
  await expect(page.getByRole("heading", { name: "Пока нет моделей" })).toBeVisible();
});

test("за пределами доставки нет доступных данных", async ({ request }) => {
  for (const name of [
    "catalog/public.json", "catalog/acceptance.json", "work/candidates.json", "experiments/",
    "tools/pipeline/cli.ts", "catalog/wooden-crate-a/v001/asset.json", "catalog/wooden-crate-a/v001/wooden-crate-a.glb",
    "catalog/tile/v002/source/tile.blend", "catalog/tile/v002/source/recipe.json", "catalog/tile/v002/reports/metrics.json",
  ]) expect((await request.get("/" + name)).status(), name).toBe(404);
});

test("клиентские файлы без производственных импортов и локальных данных", () => {
  expect(Object.keys(JSON.parse(readFileSync("work/web/public.json", "utf8")).files)).toEqual(["index.json", "translations.json"]);
  for (const file of readdirSync(shell, { recursive: true, encoding: "utf8" })) {
    if (!/\.(js|html|css|txt)$/.test(file)) continue;
    const bytes = readFileSync(shell + "/" + file, "utf8");
    expect(bytes, file).not.toMatch(/asset-pipeline|node:(fs|crypto|path|child_process)|pngjs|wooden-crate-a|Seed Post|demo-prop-|Семенная почта|\.blend\b|recipe\.json|acceptance\.json|\/Users\/|THREE_CJS|OrbitControls/);
  }
});
