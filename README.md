# AssetLab

AssetLab produces original, stylized fantasy game assets and publishes approved versions in an interactive 3D portfolio. The repository includes a Blender-to-GLB production pipeline, review criteria, and the source for the web gallery.

The [public gallery](https://assetlab.payned.workers.dev) contains three approved versions.

| Asset | Version |
|---|---|
| Seed Post | `wooden-crate-a/v002` |
| Flowering Bush | `flowering-bush-a/v003` |
| Azure Bush | `azure-bush-a/v002` |

The gallery provides search, an interactive viewer, and details about the AI models and reasoning effort used in production. See the [public selection](catalog/public.json) and the [latest interface release](docs/tasks/TASK-017.md#проверки-и-выпуск).

## Quick Start

Open the primary AssetLab checkout in Codex and invoke the skill that matches your task.

| Skill | When to use it |
|---|---|
| [`$assetlab-platform-edit`](.agents/skills/assetlab-platform-edit/SKILL.md) | Make a targeted change to web copy, styles, or behavior. Run focused checks and preview the result on a local server. |
| [`$assetlab-create`](.agents/skills/assetlab-create/SKILL.md) | Produce a versioned Blender source, GLB, and preview, run technical self-checks, and add the candidate to the local gallery. |
| [`$assetlab-review`](.agents/skills/assetlab-review/SKILL.md) | Request an optional independent Technical or Artistic review, or record the owner's acceptance of the asset's appearance. |
| [`$assetlab-release-check`](.agents/skills/assetlab-release-check/SKILL.md) | Verify release rights, file integrity, and the Web checks needed for the target build. |
| [`$assetlab-deploy`](.agents/skills/assetlab-deploy/SKILL.md) | Publish versions the owner has explicitly authorized within their rights and verify the Cloudflare deployment. |

For a new asset, start with `$assetlab-create`. It records provenance and adds the checked version to the local gallery for the owner to assess. When you are ready to publish, invoke `$assetlab-deploy` with the asset ID and version. DEPLOY reuses the technical self-check and verifies the new asset in the browser. [Repository workflow](AGENTS.md) · [Web acceptance criteria](docs/WEB_QUALITY_GATE.md)

## Run locally

From the repository root, use Node.js 24.x or 26.x and pnpm 12.10.1.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

Open [localhost:3000](http://127.0.0.1:3000/). A fresh clone can run the development shell. To try the gallery with synthetic assets, create and register a static export, then start the demo at [localhost:3002](http://127.0.0.1:3002/).

```sh
pnpm --filter @assetlab/web exec next build --webpack
node --input-type=module -e 'import { appId, register, shell } from "./tools/web/release.ts"; register(appId(shell));'
pnpm run start:demo
```

The main working copy holds the registered asset bundles, acceptance journal, and release evidence. `pnpm run build` exports the application and packages the public selection, which requires those inputs. Use an authorized export for `pnpm run start`. To prepare a local candidate snapshot, use `pnpm run catalog:local` with a registered export, then run `pnpm run start:local`. [Build and catalog documentation](docs/WEB.md#сборка-и-данные) · [Working copy](docs/STATUS.md#рабочая-копия)

## Checks

```sh
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run test:web
```

Browser tests use an empty public snapshot and a separate demo catalog. Use a disposable checkout for this test fixture and follow the setup in the [browser test guide](docs/WEB.md#браузерные-тесты). Playwright starts both servers. [Browser test configuration](playwright.config.ts)

## Production experiment

The [production experiment](experiments/infra-002/reports/REPORT.md) took a crate, a rock, a tree, and a combined scene through a Blender → GLB → Blender round trip. All 17 local interchange checks passed. [Render](experiments/infra-002/renders/preview.png) · [Measurements](experiments/infra-002/reports/verification.json)

## Project guide

The working documentation is in Russian. Start with the [project brief](docs/PROJECT.md), [current status](docs/STATUS.md), and [roadmap](docs/ROADMAP.md). See the [architecture](docs/ARCHITECTURE.md), [asset standards](docs/ASSET_STANDARDS.md), [production pipeline](tools/pipeline/README.md), and [quality gates](docs/QUALITY_GATES.md) for implementation and review details.

## Asset rights

AssetLab reserves all rights to its models. The public portfolio serves approved GLB files and previews for viewing. Source scenes, standalone textures, recipes, and working files remain private. Reuse, modification, and redistribution require permission.
