import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { inventory } from "../../packages/asset-pipeline/bundle.ts";
import { delivery, shell } from "./release.ts";

const mode = process.argv[2];
assert(mode === "local" || mode === "public");
const { root, files } = delivery(mode);
// Локальный стенд читает только зафиксированный снимок, без обхода ФС по URL.
const routes = new Map<string, Buffer>();
for (const name of Object.keys(inventory(shell, true))) routes.set("/" + name, readFileSync(join(shell, name)));
for (const name of files) routes.set("/catalog/" + name, readFileSync(join(root, name)));
// Только на loopback-стенде. Экспорт Next и обе описи остаются без диагностики.
if (mode === "local") {
  const html = routes.get("/index.html")!.toString().replace("</head>",
    '<script type="module" src="/escape.js"></script></head>');
  routes.set("/escape", Buffer.from(html));
  routes.set("/escape.js", readFileSync(new URL("./escape-local.js", import.meta.url)));
}
const types: Record<string, string> = {
  ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary",
  ".txt": "text/plain", ".woff2": "font/woff2",
};
const port = Number(process.env.PORT ?? (mode === "public" ? 3000 : 3001));
createServer((req, res) => {
  const path = req.url?.split("?")[0] || "/";
  const name = path === "/" ? "/index.html" : path;
  const found = routes.has(name);
  const file = found ? name : "/404.html";
  res.writeHead(found ? 200 : 404, {
    "Content-Type": types[file === "/escape" ? ".html" : extname(file)], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  });
  res.end(routes.get(file));
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port} (${mode})`));
