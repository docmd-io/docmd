---
title: "docmd Staging Showcase"
description: "Live pre-release QA environment for Default UI v2, containers, layouts, version tags, and plugins."
---

# docmd Staging Showcase

::: callout info "Pre-Release Staging Environment"
This site is built directly from `docmd-io/docmd` (`_playground`) via consumer tarball simulation (`tools/sim.mjs`) to verify every UI component, layout, plugin, and switcher before each release.
:::

## Explore What's New in v0.11

::: grid cols=2
::: tile "Cards, Tiles & Colors" icon=palette url="/containers/cards-and-colors"
Inspect Default UI v2 cards, preview tiles, color swatches, status tags, and steps.
::: /tile

::: tile "Code Groups, Diffs & Trees" icon=code url="/containers/code-and-files"
Test synced code groups, side-by-side diffs, and SVG-backed file trees.
::: /tile

::: tile "API Reference Layout" icon=terminal url="/api-reference"
Verify the two-column `reference` layout, `::: param` schemas, and OpenAPI console.
::: /tile

::: tile "Blog & Feed Engine" icon=newspaper url="/blog"
Preview `::: blogs` listing cards, article layout, RSS feed generation, and social sharing.
::: /tile
::: /grid

## Quick Verification Checklist

- **Version Switcher Tags**: Check the `v0.11` (`beta`) and `v0.10` (`stable`) tags in the sidebar version selector.
- **Merged Header Menubar**: Verify top navigation items, icon-only search trigger, and horizontal scroll behavior on narrow viewports.
- **Zero-Config Search & Shortcuts**: Press `/` or `Cmd+K` for search, and `?` for the keyboard shortcuts cheatsheet.
- **AI & Knowledge Outputs**: Check footer links for `llms.txt`, `sitemap.xml`, `okf/`, and `rss.xml`.
