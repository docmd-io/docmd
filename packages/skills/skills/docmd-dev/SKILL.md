---
name: docmd-dev
description: Use this skill when contributing to the docmd framework itself (cloned `docmd/` monorepo) or authoring custom plugins, templates, and engines. Covers the v0.11 monorepo architecture (`@docmd/api` lean SDK vs `@docmd/runtime`, per-platform `@docmd/engine-rust-*`, `@docmd/skills`, detached `@docmd/live`, Default UI v2 + `@docmd/template-classic`), supporting micro-libraries (`lite-audit`, `lite-matter`, `lite-mdx`, `lite-template`, `lite-hl`, `embed-lite`), plugin/template authoring (`definePlugin`, `defineTemplate`, declarative `phase`, `onRouteGraph`, `onWorkspacePostBuild`), and the CodeQL / `lite-audit` security gate.
audience: developer
load_command: docmd skills install --dev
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
  - name: docmd-skills
    when: building, configuring, validating, serving, or deploying a docmd site
  - name: docmd-writer
    when: writing, structuring, or reviewing the prose inside a docmd site
---

# docmd Agent Skill (Developer)

Use this skill when modifying the **docmd framework monorepo** or authoring a custom **plugin, template, or engine** against `@docmd/api` and `@docmd/runtime`.

## When to use this skill

Use it when any of these signals is true:
1. The working directory is the `docmd` monorepo (`packages/core`, `packages/api`, `packages/runtime`, `packages/parser`, `packages/ui`, `packages/skills`, `packages/plugins/*`, `packages/templates/*`, `packages/engines/*`).
2. The user asks to author a plugin, template, or engine, extend `@docmd/api` / `@docmd/runtime`, add a container, add a `doctor` check, or fix a core build/SPA/security bug.

## Monorepo Package Map (v0.11.0)

| Package / Path | Role |
| --- | --- |
| `packages/api` (`@docmd/api`) | Lean public SDK: TypeScript types (`DocmdConfig`, `UserConfig`, `PluginDescriptor`, `PluginHooks`, `RouteGraph`, `WorkspacePostBuildContext`), `defineConfig`, `definePlugin`, `defineTemplate`, `safePath`, URL utilities, and `TUI`. Zero engine dependencies. |
| `packages/runtime` (`@docmd/runtime`) | Heavy runtime orchestration: `loadPlugins`, `hooks`, `createHookRegistry`, declarative `phase` ordering, `onRouteGraph`, `onWorkspacePostBuild`, `runtime-deps` auto-installer, `.docmd/` `ProjectStore`, `engine` router (`optionalDependencies` for `js`/`python`/`rust`), WebSocket RPC dispatcher, `source` tools, and `registry/plugins.generated.json`. |
| `packages/core` (`@docmd/core`) | CLI (`init`, `dev`, `build`, `serve`, `doctor`, `validate`, `skills`, `live`, `stop`, `deploy`, `migrate`, `mcp`, `add`, `remove`), incremental `.docmd/cache/build` engine, `template-resolver.ts`, workspace orchestrator, production HTTP server, MCP server, and `lite-audit`-powered `doctor`. |
| `packages/parser` (`@docmd/parser`) | Markdown/CommonMark compiler, depth-aware container normaliser, all v0.11 built-in containers (`code-group`, `diff`, `filetree`, `param`, `accordion-group`, `colors`, `tile`, `blogs`, etc.), Variables Engine (opt-in `env.*`), and config validator. |
| `packages/ui` (`@docmd/ui`) | Default Template v2 (`docmd-v2`, IBM Plex Sans/Mono, 7 built-in palettes in `docmd-palettes.css`, horizontal scrolling menubar with edge fades, `layout: doc|reference|article|landing|blank`, `docmd-spa-scope` router, 12 UI locales). Pure presentation package. |
| `packages/skills` (`@docmd/skills`) | All 3 official AI agent skills (`docmd-skills`, `docmd-writer`, `docmd-dev`) + auto-detecting installer (`docmd skills install`). |
| `packages/live` (`@docmd/live`) | Browser-based Live Editor v2 runtime. Detached from `@docmd/core` dependencies and installed on demand by `docmd live`. |
| `packages/tui` (`@docmd/tui`) | Minimalist hairline-wordmark CLI UI, single-line progress bars, scoped loggers. |
| `packages/utils` (`@docmd/utils`) | Filesystem helpers, `safePath` (with `fs.realpath` containment), `asUserPath`, and centralized `workspace-resolver` (`findMonorepoRoot`, `resolveMonorepoPackageEntry`). |
| `packages/deployer` (`@docmd/deployer`) | Manifest generators (`--cloudflare`, `--vercel`, `--netlify`, `--docker`, `--github-pages`, `--nginx`, `--caddy`) with `config.redirects` export. |
| `packages/engines/*` | `js` (`@docmd/engine-js`), `python` (`@docmd/engine-python`), `rust` (`@docmd/engine-rust` with 5 per-platform `optionalDependencies`: `@docmd/engine-rust-{darwin-arm64,darwin-x64,linux-x64,linux-arm64,win32-x64}`), plus private `rust-binaries` Cargo crate workspace. |
| `packages/templates/*` | `@docmd/template-classic` (preserved Classic UI + `sky`/`ruby`/`retro` palettes) and `@docmd/template-summer` (editorial UI). `@docmd/themes` is retired. |
| `packages/plugins/*` | 12 built-in core plugins + 4 optional (`math`, `pwa`, `threads`, `iconify`) + `installer`. |

### Supporting Micro-Libraries (`supporting-libs`)

- **`lite-audit`** (`0.1.1`): 24-rule CodeQL-aligned AST security, secret, zero-telemetry privacy, supply-chain, and workflow scanner used by `pnpm security`, `verify`, `prep`, and `docmd doctor`.
- **`@docmd/lite-matter`**, **`@docmd/lite-mdx`**, **`@docmd/lite-template`**, **`@docmd/lite-hl`**, **`embed-lite`**, **`aiplug`**.

## Key Dev Commands & Mandatory Gate

- `pnpm -r run build` — build all workspace packages cleanly.
- `pnpm prep` — full maintenance pipeline (lint with 0 warnings, `lite-audit` security audit with 0 findings, 6-worker parallel test suite across 51+ test files). Must leave a clean `git status` tree.
- `pnpm security` / `pnpm security:changed` — run `lite-audit` directly.
- `pnpm lint` — ESLint (must pass with 0 errors and 0 warnings).
- `node tools/bump.js <version>` — bump all workspace packages + Cargo.toml/Cargo.lock.

## Reference index

| Reference | Use it for |
| --- | --- |
| `references/api-dev.md` | `@docmd/api` + `@docmd/runtime` internals, `definePlugin`/`defineTemplate`, `createHookRegistry`, `RouteGraph`, `WorkspacePostBuildContext`, `ProjectStore`, RPC, and source tools |
| `references/plugin-development.md` | Authoring plugins, `package.json#docmd`, 16 capabilities (`workspace-post-build`, `route-graph`), declarative `phase`, `triggers`, `AssetCondition`, `onDoctorCheck` |
| `references/template-development.md` | Authoring templates with `defineTemplate`, 12 slots, `palettes`/`fonts`/`paletteCss` descriptor fields, and CSS priority chain |
| `references/engines.md` | JS, per-platform Rust N-API, and Python engines, Docker Alpine musl cross-compilation |
| `references/security-and-regression-checklist.md` | Mandatory CodeQL + `lite-audit` gate (`safePath` + `fs.realpath`, linear-time sanitizers, `securityLevel: 'strict'` Mermaid, opt-in `env.*`, clean git tree) |
