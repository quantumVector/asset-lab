import { builtinModules } from "node:module";
import next from "@next/eslint-plugin-next";
import hooks from "eslint-plugin-react-hooks";
import ts from "typescript-eslint";

export default [
  { ignores: ["**/.next/**", "apps/web/out/**", "**/next-env.d.ts", "**/node_modules/**"] },
  ...ts.configs.recommended,
  {
    files: ["apps/web/app/**/*.{ts,tsx}", "packages/asset-schema/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: builtinModules,
        patterns: ["node:*", "**/asset-pipeline/**", "@assetlab/asset-pipeline", "**/tools/**", "pngjs"],
      }],
    },
  },
  {
    files: ["apps/web/app/**/*.{ts,tsx}"],
    plugins: { "@next/next": next, "react-hooks": hooks },
    settings: { next: { rootDir: "apps/web/" } },
    rules: {
      ...next.configs["core-web-vitals"].rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
];
