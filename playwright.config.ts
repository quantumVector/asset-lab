import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "./tests/e2e",
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: { baseURL, channel: process.env.PW_CHANNEL, trace: "retain-on-failure" },
  webServer: [
    { command: "pnpm run start", env: { PORT: "4173" }, url: baseURL },
    { command: "pnpm run start:demo", env: { PORT: "4174" }, url: "http://127.0.0.1:4174" },
  ],
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } },
  ],
});
