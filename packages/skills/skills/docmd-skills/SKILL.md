---
name: docmd-skills
description: Use this skill when working with a docmd site: scaffolding, configuring, building, serving in production, running diagnostics (`doctor` + `lite-audit`), validating links, using variables & personalisation, authoring containers/MDX/playgrounds/blogs/OpenAPI reference pages, configuring plugins, or deploying. Covers the CLI, typed `DocmdConfig` (`defineConfig`), templates & palettes, layouts, blog & RSS, 8-provider analytics, MCP (`stdio` and `POST /mcp`), migration, and deployment.
audience: user
load_command: docmd skills install
version: 0.11.0
verified_against:
  docmd: "0.11.0"
  node: ">=20"
  dev_node: ">=24"
  tested_on: 2026-12-16
repository: https://github.com/docmd-io/docmd
docs: https://docs.docmd.io
llms_context: https://docs.docmd.io/llms-full.txt
siblings:
  - name: docmd-dev
    when: working on the docmd framework itself (cloned `docmd/` monorepo) or authoring custom plugins/templates/engines
  - name: docmd-writer
    when: writing, structuring, or reviewing the prose inside a docmd site
---

# docmd Agent Skill (User / Site Operator)

Use this skill when the user wants to **build, configure, validate, serve, or deploy a docmd v0.11 documentation site**. Installed via `npx docmd skills install` alongside **docmd-writer** (and **docmd-dev** via `--dev`).

## When to use this skill

Use it when the user wants to:

- Scaffold a new docmd site (`npx @docmd/core init`) or install/update agent skills (`docmd skills install`)
- Run the dev server (`dev`), incremental static build (`build`, `--no-cache`, `--strict`), production HTTP server (`serve`), deep diagnostics (`doctor` with workspace + `lite-audit`), link linter (`validate`), Live Editor (`live`, installed on demand), or deploy generator (`deploy --cloudflare | --vercel | --netlify | --docker | --github-pages | --nginx | --caddy`)
- Edit `docmd.config.json` / `.jsonc` / `.ts` (`import { defineConfig } from '@docmd/core'` or `@docmd/api`) using the unified `template` (`default` | `classic` | `summer` | `@docmd/template-*`) + `theme.palette` + `theme.font` + `blog` + grouped `workspace.projects` + nav `badge`/`tag` schema
- Choose page layouts via `layout: doc | reference | article | landing | blank` frontmatter (and configure blogs with `::: blogs`, `config.blog`, and automatic `/blog/feed.xml` RSS 2.0 feeds)
- Use the **Variables & Personalisation Engine** (`{{ var || "fallback" }}`, `docmd.*`, `site.*`, `page.*`, opt-in `env.*` via `DOCMD_VAR_*` / `allowEnv`, reactive `user.*` via `window.docmd.var`)
- Author docmd-flavoured Markdown, built-in `:::` containers (`callout`, `card`, `grids`, `tabs`, `code-group`, `diff`, `filetree`, `param`/`field`/`response-field`, `steps`, `accordion`/`accordion-group`/`collapsible`, `color`/`colors`, `tile`, `button`, `tag`, `hero`, `embed`, `changelog`, `blogs`, `openapi`, `mermaid`, `playground`, `tip`/`tooltip`), or native **MDX**
- Configure built-in plugins (`search`, `ai`, `seo`, `sitemap`, `analytics` with 8 providers, `llms`, `okf`, `mermaid`, `openapi` with Live/Mock API Console, `git`, `playground`, `mdx`) or optional plugins (`math`, `pwa`, `threads`, `iconify`)
- Connect to `docmd mcp` over `stdio` or `POST /mcp` (`search_docs`, `list_docs`, `read_doc`, `get_config`, `validate_docs`, `get_llms_context`)
- Migrate from Docusaurus, MkDocs, VitePress, Starlight, Mintlify, Fumadocs, GitBook, Nextra, Docsify, or legacy docmd configs (`docmd migrate`)

Do not use it for: prose craft and Diataxis structure (call **docmd-writer**), or editing the `docmd/` monorepo internals / authoring custom packages (call **docmd-dev**).

## Key v0.11 Config & Syntax Highlights

- **Templates & Palettes**: Set `"template": "default" | "classic" | "summer"` at the top level (or root `docmd.config.json` to inherit across workspace projects) and `"theme": { "palette": "indigo", "appearance": "system", "font": "editorial" }`. `@docmd/themes` is retired; `sky`, `ruby`, and `retro` palettes live inside `@docmd/template-classic`.
- **Typed Config**: Use `import { defineConfig, type DocmdConfig } from '@docmd/core'` (or `@docmd/api`). `UserConfig` is an alias for `DocmdConfig`.
- **Layouts & Blog**: Frontmatter `layout: reference` renders the 2-column API shell; `layout: article` renders the 3-column blog post shell; `::: blogs view:"grid" limit:6 /:::` renders paginated blog indexes; `/blog/feed.xml` is generated automatically when blog posts exist.
- **New Containers**: `::: code-group` (synced tabs), `::: diff` (Unified/Split toggle), `::: filetree` (SVG icons + highlights), `::: param` / `::: field` / `::: response-field`, `::: accordion` / `::: accordion-group exclusive`, `::: colors [compact]` / `::: color #hex "Label" /:::`, `::: tile`, and `::: openapi ./spec.yaml GET /items`.
- **Incremental Builds**: `.docmd/cache/build` stores per-page SHA-256 manifests for up to 52x faster warm rebuilds (`--no-cache` bypasses).
- **Cross-Boundary SPA**: Automatic via `<meta name="docmd-spa-scope">`; cross-project, cross-template, cross-version, and cross-locale links hand off cleanly with zero manual `data-spa-ignore` hacks.

## Reference index

| Reference | Use it for |
| --- | --- |
| `references/cli.md` | All `docmd` subcommands (`init`, `dev`, `build`, `serve`, `doctor`, `validate`, `skills`, `live`, `stop`, `deploy`, `migrate`, `mcp`, `add`, `remove`) |
| `references/config.md` | Typed `DocmdConfig`, `template`, `theme.palette`/`font`, `blog`, `static` (`public/`), `exclude`, navigation & `badge`/`tag`, layout, menubar, banners, `security`, `i18n`, `versions`, `serve`, `cloud` |
| `references/variables.md` | `{{ var \|\| 'default' }}`, `\{{ escaped }}`, `docmd.*` / `site.*` / `page.*`, opt-in `env.*`, reactive `user.*` & `window.docmd.var` |
| `references/formatting.md` | All built-in `:::` containers, `::: /type` closers, `code-group`, `diff`, `filetree`, `param`, `accordion-group`, `colors`, `tile`, `blogs`, `openapi`, `playground`, `mermaid`, `tip`, Iconify, MDX, and `layout:` frontmatter |
| `references/plugins.md` | 12 built-in core plugins (including 8-provider `analytics` & OpenAPI API Console), 4 optional plugins (`math`, `pwa`, `threads`, `iconify`), and pre-flight auto-install |
| `references/deployment.md` | Static hosting, `docmd serve`, `docmd deploy --cloudflare / --vercel / --netlify / --docker / --github-pages`, redirects, Docker, CI |
| `references/validation.md` | Workspace-aware `docmd doctor` (broken links, anchors, assets, orphans, `lite-audit` security & secret checks), `docmd validate --strict`, `.docmdignore` |
| `references/migration.md` | Migrating from Mintlify, Fumadocs, Docusaurus, MkDocs, VitePress, Starlight, GitBook, Nextra, Docsify, and legacy docmd configs |
| `references/workspaces.md` | Multi-project workspaces with grouped `workspace.projects`, root `template` inheritance, `hidden: true` projects, and project switcher |
| `references/api-user.md` | Programmatic Node API (`build`, `dev`, `serve`, `buildWorkspace`, `defineConfig`), `@docmd/live` browser compiler, client runtime, and 6 MCP tools |

## Cross-skill navigation

- **docmd-dev**: load when editing the `docmd/` framework monorepo or building a custom plugin, template, or engine.
- **docmd-writer**: load whenever writing, structuring, translating, or reviewing documentation prose.
