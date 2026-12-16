import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appId, pack, register, shell } from "./release.ts";

const command = process.argv[2];
if (command === "build") {
  register(null);
  assert(!existsSync("apps/web/public"), "Статические входы разрешены только через сборщик каталога");
  execFileSync("pnpm", ["--filter", "@assetlab/web", "exec", "next", "build"], { stdio: "inherit" });
  register(appId(shell));
  pack("public");
} else {
  assert(command === "local" || command === "public");
  pack(command);
}
