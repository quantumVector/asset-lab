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

## Planned workflow

1. Build and revise the asset locally in Blender with AI assistance over MCP.
2. Keep editable sources, exported GLB files, previews, and measured statistics together under a versioned catalog entry.
3. Review technical quality, art direction, and browser compatibility independently.
4. With the owner's explicit approval, ship selected assets and public metadata to a read-only Next.js gallery. Blender and MCP stay local.

## Project guide

The working documentation is in Russian. Start with the [project brief](docs/PROJECT.md), [current status](docs/STATUS.md), and [roadmap](docs/ROADMAP.md). See the [architecture](docs/ARCHITECTURE.md), [asset standards](docs/ASSET_STANDARDS.md), [quality gates](docs/QUALITY_GATES.md), and [contribution workflow](AGENTS.md) for details.

AssetLab is a public portfolio of original 3D models. All rights are reserved for the assets. After approval and separate release authorization, the interactive gallery may deliver GLB files and previews for viewing. Source scenes, standalone textures, recipes, and working files remain private. The portfolio grants no permission to reuse, modify, or redistribute the assets.
