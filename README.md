# AssetLab

AssetLab is a project for building a library of original, stylized fantasy environments for games. The goal is to make each asset reproducible, review its artistic quality, and show the finished GLB in an interactive web gallery.

## Current state

This repository contains the project foundation and a local Blender production experiment. The web viewer, gallery, and reusable production tools are planned. There is no application to install or run yet.

The [production experiment](experiments/infra-002/reports/REPORT.md) took a crate, a rock, a tree, and a combined scene through a Blender → GLB → Blender round trip. All 17 checks passed. See the [render](experiments/infra-002/renders/preview.png) and [measurements](experiments/infra-002/reports/verification.json). These results cover local interchange only. The first library asset will have its own artistic and browser reviews.

## Planned workflow

1. Build and revise the asset locally in Blender with AI assistance over MCP.
2. Keep editable sources, exported GLB files, previews, and measured statistics together under a versioned catalog entry.
3. Review technical quality, art direction, and browser compatibility independently.
4. With the owner's explicit approval, ship selected assets and public metadata to a read-only Next.js gallery. Blender and MCP stay local.

## Project guide

The working documentation is in Russian. Start with the [project brief](docs/PROJECT.md), [current status](docs/STATUS.md), and [roadmap](docs/ROADMAP.md). See the [architecture](docs/ARCHITECTURE.md), [asset standards](docs/ASSET_STANDARDS.md), [quality gates](docs/QUALITY_GATES.md), and [contribution workflow](AGENTS.md) for details.

AssetLab is intended to be open source. Code and content licenses are pending. No reuse permissions are specified here.
