---
title: Migration Guide
description: Migrating from 20+ external documentation platforms (including MkDocs pymdownx.tabbed content tabs) and upgrading legacy docmd configs to docmd 0.11.1.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Migration Guide

## 1. Automated Migration (`docmd migrate`)

`docmd migrate` supports **20+ documentation platforms** plus in-place legacy `docmd` config upgrades:

```bash
# Auto-detect the source platform in the current repository
npx @docmd/core migrate --auto

# Preview changes without modifying files on disk
npx @docmd/core migrate --mkdocs --dry-run

# Specify a source explicitly (flag or --from)
npx @docmd/core migrate --docusaurus
npx @docmd/core migrate --from vitepress

# Upgrade a legacy docmd config file in place
npx @docmd/core migrate --upgrade
npx @docmd/core migrate --upgrade --dry-run
```

### Supported External Platforms (20)

| Flag | Source Platform | Detected Source Files |
| :--- | :--- | :--- |
| `--docusaurus` | Docusaurus (v2/v3/v4) | `docusaurus.config.*`, `sidebars.*` |
| `--mkdocs` | MkDocs / Material for MkDocs | `mkdocs.yml` |
| `--vitepress` | VitePress | `.vitepress/config.*` |
| `--starlight` | Astro Starlight | `astro.config.*`, `src/content/docs/` |
| `--mintlify` | Mintlify | `docs.json` / `mint.json` |
| `--gitbook` | GitBook | `.gitbook.yaml`, `SUMMARY.md` |
| `--nextra` | Nextra (v2/v3/v4) | `theme.config.*`, `_meta.*` |
| `--fumadocs` | Fumadocs | `content/docs/`, `meta.json` |
| `--vocs` | Vocs | `vocs.config.*` |
| `--rspress` | Rspress | `rspress.config.*`, `_meta.json` |
| `--docsify` | Docsify | `index.html`, `_sidebar.md` |
| `--mdbook` | Rust mdBook | `book.toml`, `SUMMARY.md` |
| `--hugo` | Hugo (Docsy / Hextra / Book) | `hugo.toml` / `config.toml` |
| `--readme` | ReadMe | ReadMe.io Markdown exports |
| `--fern` | Fern Docs | `fern/docs.yml` |
| `--redocly` | Redocly Realm | `redocly.yaml`, `sidebars.yaml` |
| `--vuepress` | VuePress | `.vuepress/config.*` |
| `--docus` | Nuxt Docus | `content/`, `app.config.*` |
| `--jekyll` | Jekyll / Just the Docs | `_config.yml` |
| `--github-wiki` | GitHub Wiki | `Home.md`, `_Sidebar.md` |

---

## 2. MkDocs `pymdownx.tabbed` Content Tabs (`#335`)

`docmd migrate --mkdocs` automatically converts Material for MkDocs `pymdownx.tabbed` content tabs (including default-selected `===+` and alternate `===!` tab markers) into native `::: tabs` / `::: tab` containers while preserving indented code blocks and nested content:

```markdown
<!-- Before (MkDocs pymdownx.tabbed) -->
=== "npm"

    ```bash
    npm install @docmd/core
    ```

===+ "pnpm"

    ```bash
    pnpm add @docmd/core
    ```

===! "yarn"

    ```bash
    yarn add @docmd/core
    ```
```

Converts cleanly to:

```markdown
<!-- After (docmd v0.11.1) -->
::: tabs
::: tab "npm"
```bash
npm install @docmd/core
```
::: /tab
::: tab "pnpm"
```bash
pnpm add @docmd/core
```
::: /tab
::: tab "yarn"
```bash
yarn add @docmd/core
```
::: /tab
::: /tabs
```

---

## 3. Upgrading Legacy `docmd` Configurations

Run `npx @docmd/core migrate --upgrade` (or `--upgrade --dry-run` first) to rewrite retired keys to the modern `v0.11.1` schema:

| Legacy Key / File | Modern `v0.11.1` Equivalent |
| :--- | :--- |
| `siteTitle` | `title` |
| `siteUrl` / `baseUrl` | `url` |
| `srcDir` / `source` | `src` |
| `outputDir` / `outDir` | `out` |
| `theme.template` / `theme.name` | Top-level `template` (`"default" \| "classic" \| "summer"`) + `theme.palette` |
| `theme.defaultMode` | `theme.appearance` (`"system" \| "light" \| "dark"`) |
| `theme.enableModeToggle` | `layout.optionsMenu.components.themeSwitch` |
| `customCss` / `customJs` (root) | `theme.customCss` / `theme.customJs` |
| `htmlPolicy` / `security.htmlPolicy` | `security.html` |
| `copyCode`, `pageNavigation`, `focusMode`, `print` (root) | `layout.copyCode`, `layout.pageNavigation`, `layout.focusMode`, `layout.print` |
| `sponsor` (root) | `layout.optionsMenu.components.sponsor` |
| `footer` (string) | `layout.footer` (`{ style, copyright, content, branding }`) |
| `docmd.workspace.js` / root `projects` | Root `docmd.config.json` `workspace.projects` |

---

## 4. Platform Syntax Conversion Quick Reference

Because `@docmd/plugin-mdx` (`@docmd/lite-mdx`) ships built in, `.mdx` files and common JSX components (`<Callout>`, `<Tabs>`, `<Tab>`, `<Steps>`, `<Cards>`, `<Card>`) from Mintlify, Nextra, Fumadocs, and Docusaurus work natively without stripping `.mdx` extensions.

| Source Platform | Admonitions / Callouts | Tabs / Code Groups | Static Root Files |
| :--- | :--- | :--- | :--- |
| **Docusaurus** | `:::note Title` -> `::: callout note "Title"` (or `<Callout>`) | `<Tabs>` / `<TabItem>` -> `<Tabs>` / `<Tab>` or `::: tabs` | `static/` -> `public/` |
| **VitePress** | `::: tip Title` -> `::: callout tip "Title"` | `::: code-group` works natively in `docmd` v0.11 | `public/` -> `public/` |
| **MkDocs (Material)** | `!!! note "Title"` -> `::: callout note "Title"` | `=== "Tab"`, `===+`, `===!` -> `::: tabs` + `::: tab` | `docs/CNAME` -> `public/CNAME` |
| **Mintlify** | `<Note>`, `<Warning>`, `<Tip>` -> `<Callout type="...">` | `<Tabs>`, `<Tab>`, `<Steps>`, `<Card>` work natively | Root files -> `public/` |
| **GitBook** | `{% hint style="info" %}` -> `::: callout info` | `{% tabs %}` / `{% tab title="..." %}` -> `::: tabs` / `::: tab` | `.gitbook/assets/` -> `assets/` |

---

## 5. Post-Migration Verification Checklist

Run these three commands after any migration to verify routes, security hygiene, links, and compiled output:

```bash
# 1. Inspect config, routes, plugins, and lite-audit security checks
npx @docmd/core doctor

# 2. Validate internal links, assets, and container source paths
npx @docmd/core validate --strict

# 3. Perform a clean strict production build
npx @docmd/core build --no-cache --strict
```
