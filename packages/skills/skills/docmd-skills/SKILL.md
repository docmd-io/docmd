---
name: docmd-skills
description: >
  Build, configure, validate, serve, migrate, and deploy docmd documentation sites.
  Use when working with docmd.config.json/ts, CLI commands (init, dev, build, serve, doctor,
  validate, migrate, deploy, mcp, skills), templates and palettes, layouts, blogs, variables,
  ::: containers, MDX, OpenAPI, workspaces, or official plugins.
license: MIT
compatibility: Node.js >=20
metadata:
  docs: "https://docs.docmd.io"
  llms: "https://docs.docmd.io/llms-full.txt"
  repository: "https://github.com/docmd-io/docmd"
---

# docmd Site Operator

Operate, bootstrap, and configure `docmd` documentation sites cleanly without guessing deprecated keys or broken container syntax.

## Before You Start: Check or Install `docmd`

Users can install these skills standalone via `npx docmd-skills` before installing `docmd` itself. Before running any `docmd` CLI command, check whether `@docmd/core` is available and install it safely if missing:

```bash
# 1. Check if docmd is already installed locally or globally
npx --no-install docmd --version || command -v docmd

# 2. If missing, install into the current Node project (recommended):
npm install -D @docmd/core        # or: pnpm add -D @docmd/core

# Or install globally:
npm install -g @docmd/core

# Or run without installing first:
npx @docmd/core init
npx @docmd/core dev
```

Once `@docmd/core` is installed, every CLI command (`init`, `dev`, `build`, `serve`, `validate`, `doctor`, `migrate`, `deploy`, `mcp`, `skills`) works out of the box.

## Routing Between Sibling Skills

| Task | Load this skill |
| :--- | :--- |
| Install `docmd`, configure, build, validate, migrate, serve, or deploy a site | `docmd-skills` (this skill) |
| Write, structure, edit, or translate documentation prose | `docmd-writer` |
| Edit the `docmd` monorepo or author a custom plugin, template, or engine | `docmd-dev` |

## Standard Agent Workflow

1. **Ensure `docmd` is available:** Check `docmd --version` (or install `@docmd/core` per the section above).
2. **Inspect first:** Read `docmd.config.json` (or `.jsonc`/`.ts`) before editing. If connected to `docmd mcp`, use `get_config`, `list_docs`, `search_docs`, and `read_doc`.
3. **Load only the reference you need:** Pick the matching file from the Reference Map below rather than guessing syntax.
4. **Verify before finishing:** Run `docmd validate` and `docmd doctor` (or `docmd build --strict`) so broken links, unclosed containers, or security issues are caught immediately.

```bash
npx docmd validate
npx docmd doctor
npx docmd build --strict
```

## Non-Negotiable Rules

- **Config schema:** Use top-level `"template": "default" | "classic" | "summer"` and `"theme": { "palette": "...", "appearance": "system", "font": "..." }`. Do NOT invent retired keys (`siteTitle`, `theme.name`, `@docmd/themes`, `docmd.workspace.js`).
- **Typed configs:** Import `defineConfig` and `DocmdConfig` from `@docmd/core` or `@docmd/api`.
- **Container closers:** Close nested containers with explicit typed closers (`::: /tab`, `::: /tabs`, `::: /callout`). Self-closing inline/leaf containers end with `/:::` (for example `::: icon zap color:warning /:::` or `::: blogs view:"grid" limit:6 /:::`).
- **Relative asset paths:** Keep relative Markdown links such as `../assets/diagram.png` standard; `@docmd/parser` resolves them safely inside subpath, workspace, and offline builds.
- **Workspaces:** Define multi-project portals inside root `docmd.config.json` under `workspace.projects` (grouped or flat). `workspace.switcher.showPath` defaults to `false`.
- **Incremental cache:** `.docmd/cache/build` caches parsed pages automatically; pass `--no-cache` when troubleshooting full rebuilds.
- **Built-in UI locales (13):** `ar` (RTL), `de`, `en`, `es`, `fr`, `hi`, `ja`, `ko`, `pt-BR`, `ru`, `tr`, `zh`, `zh-TW`.

## Quick Feature Cheat Sheet

- **Layouts (`layout:` frontmatter):** `doc` (default), `reference` (2-column API shell), `article` (3-column blog post with automatic `/blog/feed.xml` RSS), `landing`, `blank`.
- **Key containers:** `callout`, `card`, `tile`, `grids`, `tabs`, `code-group`, `diff`, `filetree`, `param`/`field`/`response-field`, `steps`, `accordion`/`accordion-group`, `colors`/`color`, `button`, `tag`, `icon`, `hero`, `embed`, `changelog`, `blogs`, `openapi`, `mermaid`, `playground`, `tip`/`tooltip`.
- **Variables:** `{{ var || "fallback" }}`, `\{{ escaped }}`, built-in `docmd.*`/`site.*`/`page.*`, opt-in `env.*` (`DOCMD_VAR_*` or `allowEnv`), and reactive `user.*` (`window.docmd.var`).
- **Plugins (12 built-in + 4 optional):** Built-in `search` (MiniSearch + Arctic-XS / Granite 97M Int8 semantic vectors & BYOM), `ai` (`docmd-assistant` + Cloud Relay / `cloud.assistant.thinking`), `seo`, `sitemap`, `analytics` (8 providers), `llms`, `okf`, `mermaid`, `openapi`, `git`, `playground`, `mdx`. Optional: `math`, `pwa`, `threads`, `iconify`.
- **MCP resources:** `docmd mcp` (`stdio` or `POST /mcp` on `docmd serve`) exposes `search_docs`, `list_docs`, `read_doc`, `get_config`, `validate_docs`, `get_llms_context`, plus live `docmd://skills/*` resources.

## Reference Map

Load only the specific guide required for the current task:

| Reference | Load when |
| :--- | :--- |
| [references/cli.md](./references/cli.md) | Running or scripting any `docmd` CLI command (`init`, `dev`, `build`, `serve`, `doctor`, `validate`, `skills`, `live`, `deploy`, `migrate`, `mcp`, `add`, `remove`) |
| [references/config.md](./references/config.md) | Editing `docmd.config.json`/`.ts`, navigation badges/tags, templates, palettes, fonts, menubar, banners, `blog`, `i18n`, `versions`, `security`, `serve`, `cloud` |
| [references/formatting.md](./references/formatting.md) | Authoring frontmatter, `:::` containers, `::: icon`, `code-group`, `diff`, `filetree`, `param`, `tile`, `blogs`, `openapi`, `playground`, `mermaid`, MDX |
| [references/variables.md](./references/variables.md) | Using `{{ var }}` interpolation, `docmd.*`/`site.*`/`page.*`, opt-in `env.*`, or reactive `user.*` personalisation |
| [references/plugins.md](./references/plugins.md) | Configuring any of the 12 core plugins (including semantic search & AI Cloud Relay) or 4 optional plugins |
| [references/workspaces.md](./references/workspaces.md) | Setting up multi-project portals in root `docmd.config.json`, shared defaults, hidden palette showcases, or `workspace.switcher.showPath` |
| [references/validation.md](./references/validation.md) | Diagnosing issues with `docmd validate`, `docmd doctor`, `lite-audit`, `.docmdignore`, or fenced container rules |
| [references/migration.md](./references/migration.md) | Migrating from Docusaurus, MkDocs (including `pymdownx.tabbed` content tabs), VitePress, Starlight, Mintlify, GitBook, Nextra, Docsify, or legacy docmd |
| [references/deployment.md](./references/deployment.md) | Deploying static output, configuring `docmd serve`, `public/` static root, redirects, Docker, or `docmd deploy` manifests |
| [references/api-user.md](./references/api-user.md) | Calling programmatic Node APIs (`buildSite`, `startDevServer`, `startServe`), `window.docmd`, `@docmd/live`, or connecting MCP clients |
