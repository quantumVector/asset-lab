# AssetLab

AssetLab is a project for building a library of original, stylized fantasy environments for games. The goal is to make each asset reproducible, review its artistic quality, and show the finished GLB in an interactive web gallery.

## Current state

The repository includes a [local production pipeline](tools/pipeline/README.md) and a [read-only web foundation](docs/WEB.md). The [public gallery](https://assetlab.payned.workers.dev) includes an interactive 3D viewer and the approved `wooden-crate-a/v002` asset.

Use Node.js 24.x or 26.x and pnpm 12.10.1 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run test:web
pnpm run build
pnpm exec playwright install chromium
pnpm run test:e2e
pnpm run start
```

Open [localhost](http://127.0.0.1:3000/). For UI development, use `pnpm run dev`. The production build validates [the public selection](catalog/public.json) and packages files separately from the static app. Local candidate data stays outside the public set.

The [production experiment](experiments/infra-002/reports/REPORT.md) took a crate, a rock, a tree, and a combined scene through a Blender → GLB → Blender round trip. All 17 checks passed. See the [render](experiments/infra-002/renders/preview.png) and [measurements](experiments/infra-002/reports/verification.json). These results cover local interchange only. The first library asset will have its own artistic and browser reviews.

## Quick Start

Open the primary AssetLab checkout in Codex and invoke the skill for the stage you need.

| Skill | Outcome |
|---|---|
| [`$assetlab-create`](.agents/skills/assetlab-create/SKILL.md) | Builds a versioned BLEND, GLB, textures, and preview, runs a technical self-check, and adds the candidate to the local gallery. |
| [`$assetlab-review`](.agents/skills/assetlab-review/SKILL.md) | Runs independent Technical and Artistic review on the same version and rechecks affected criteria after fixes. |
| [`$assetlab-release-check`](.agents/skills/assetlab-release-check/SKILL.md) | Checks rights and integrity first, verifies new models in the primary browser, and checks platform behavior when the app changes. |
| [`$assetlab-deploy`](.agents/skills/assetlab-deploy/SKILL.md) | Arranges any missing independent checks, obtains owner approval and separate publication authorization, then deploys to Cloudflare and verifies the live release. |

Each skill accepts a direct request. For a new model, run `$assetlab-create`, then invoke `$assetlab-deploy` with the asset ID and version when you want to publish it. You can also run the review and release checks on their own. See the [working agreement](AGENTS.md) and [Web acceptance criteria](docs/WEB_QUALITY_GATE.md).

For a targeted platform change, invoke `$assetlab-platform-edit` in Codex. The skill covers focused checks and a preview on the local development server. [Platform edit skill](.agents/skills/assetlab-platform-edit/SKILL.md)

## Project guide

The working documentation is in Russian. Start with the [project brief](docs/PROJECT.md), [current status](docs/STATUS.md), and [roadmap](docs/ROADMAP.md). See the [architecture](docs/ARCHITECTURE.md), [asset standards](docs/ASSET_STANDARDS.md), [quality gates](docs/QUALITY_GATES.md), and [contribution workflow](AGENTS.md) for details.

AssetLab is a public portfolio of original 3D models. All rights are reserved for the assets. After approval and separate release authorization, the interactive gallery may deliver GLB files and previews for viewing. Source scenes, standalone textures, recipes, and working files remain private. The portfolio grants no permission to reuse, modify, or redistribute the assets.
