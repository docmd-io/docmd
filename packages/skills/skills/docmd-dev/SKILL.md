---
name: docmd-dev
description: >
  Contribute to the docmd monorepo or build custom plugins, templates, and build engines against
  @docmd/api and @docmd/runtime. Use when working inside packages/* (core, api, runtime, parser,
  ui, skills, plugins, templates, engines, deployer, live) or supporting micro-libraries
  (lite-audit, lite-matter, lite-mdx, lite-template, lite-hl, embed-lite, aiplug), or when enforcing
  the pnpm prep, CodeQL, and lite-audit security gate.
license: MIT
compatibility: Node.js >=24 for monorepo dev, >=20 runtime target (pnpm workspace)
metadata:
  version: "0.11.1"
  docs: "https://docs.docmd.io"
  llms: "https://docs.docmd.io/llms-full.txt"
  repository: "https://github.com/docmd-io/docmd"
---

# docmd Framework & Plugin Developer

Contribute safely to the `docmd` monorepo or author first-class plugins, templates, and engines using `@docmd/api` and `@docmd/runtime`.

## Routing Between Sibling Skills

| Task | Load this skill |
| :--- | :--- |
| Edit `docmd/` internals, plugins, templates, engines, or CI/security rules | `docmd-dev` (this skill) |
| Configure or operate an existing `docmd` site | `docmd-skills` |
| Write or review documentation prose | `docmd-writer` |

## Monorepo Package Architecture (v0.11.1)

| Package | Role |
| :--- | :--- |
| `packages/api` (`@docmd/api`) | Lean public SDK: TypeScript types (`DocmdConfig`, `PluginDescriptor`, `PluginHooks`, `RouteGraph`, `WorkspacePostBuildContext`), `defineConfig`, `definePlugin`, `defineTemplate`, `safePath`, URL helpers, and `TUI`. Zero heavy runtime dependencies. |
| `packages/runtime` (`@docmd/runtime`) | Hook orchestration (`loadPlugins`, `createHookRegistry`), declarative `phase` ordering, `onRouteGraph`, `onWorkspacePostBuild`, `runtime-deps` installer, `.docmd/` `ProjectStore`, engine router, and WebSocket RPC dispatcher. |
| `packages/core` (`@docmd/core`) | CLI commands, incremental `.docmd/cache/build`, `template-resolver`, workspace orchestrator, production HTTP server (`serve`), MCP server (`mcp` with live `docmd://skills/*`), and `lite-audit`-powered `doctor`. |
| `packages/parser` (`@docmd/parser`) | Markdown compiler, depth-aware container normaliser, all v0.11 built-in containers, Variables Engine (opt-in `env.*`), Unicode-safe heading/route slugs, and `url-utils`. |
| `packages/ui` (`@docmd/ui`) | Default Template v2 (`docmd-v2`), 7 palettes in `docmd-palettes.css`, layouts (`doc`, `reference`, `article`, `landing`, `blank`), `docmd-spa-scope` router, and 13 built-in UI locales (including `pt-BR`). |
| `packages/skills` (`@docmd/skills`) | Bundled `docmd-skills`, `docmd-writer`, and `docmd-dev` agent skills, auto-detecting installer (`docmd skills install`), and MCP skill resource helpers. |
| `packages/live` (`@docmd/live`) | Detached browser Live Editor runtime (installed on demand by `docmd live`). |
| `packages/engines/*` | `js` (`@docmd/engine-js`), `python` (`@docmd/engine-python`), `rust` (`@docmd/engine-rust` + 5 per-platform `optionalDependencies` published via decoupled `binary-publish.yml`). |
| `packages/templates/*` | `@docmd/template-classic` (with `sky`, `ruby`, `retro` palettes) and `@docmd/template-summer`. `@docmd/themes` is retired. |
| `packages/plugins/*` | 12 built-in core plugins + 4 optional (`math`, `pwa`, `threads`, `iconify`) + `installer`. |

Supporting micro-libraries: `lite-audit` (`0.1.3`), `@docmd/lite-matter`, `@docmd/lite-mdx`, `@docmd/lite-template`, `@docmd/lite-hl`, `embed-lite`, `aiplug`, `docmd-assistant`, `docmd-search`.

## Mandatory Verification Gate

Run these before committing or opening a PR:

```bash
pnpm -r run build          # Compile all workspace packages cleanly
pnpm lint                  # ESLint: 0 errors, 0 warnings
pnpm security              # lite-audit@0.1.3: 0 findings (AST, secrets, workflows)
pnpm prep                  # Full lint + security + parallel test suite + clean git tree
```

Version bumps across all workspace packages and Cargo manifests use `node tools/bump.js <version>`.

## Hard Engineering & Security Rules

- **Path containment:** Always resolve user-supplied paths with `safePath` + `fs.realpath` containment; never concatenate untrusted segments.
- **No ReDoS or XSS:** Avoid nested/unanchored regex quantifiers (use linear trimming loops); escape HTML in plugin outputs and use `.textContent` (never `.innerHTML`) for client variable hydration.
- **Clean `stdout` in `docmd mcp`:** `stdout` is strictly JSON-RPC 2.0 frames; write diagnostics to `stderr`.
- **No shell injection:** Always use `spawnSync` / `execFile` with explicit argument arrays and `shell: false`.
- **Clean git tree:** `pnpm -r run build` and `pnpm prep` must leave zero untracked or dirty files.

## Reference Map

| Reference | Load when |
| :--- | :--- |
| [references/api-dev.md](./references/api-dev.md) | Using `@docmd/api` + `@docmd/runtime` helpers, `RouteGraph`, `WorkspacePostBuildContext`, `ProjectStore`, RPC, or source tools |
| [references/plugin-development.md](./references/plugin-development.md) | Authoring a plugin, `package.json#docmd`, capabilities, declarative `phase`, `AssetCondition`, or `onDoctorCheck` |
| [references/template-development.md](./references/template-development.md) | Authoring a template with `defineTemplate`, EJS slots, `palettes`/`fonts`/`paletteCss`, and CSS cascade order |
| [references/engines.md](./references/engines.md) | Working on JS, Rust N-API, or Python engines, decoupled `binary-publish.yml`, or cross-compilation |
| [references/security-and-regression-checklist.md](./references/security-and-regression-checklist.md) | Reviewing any PR or core change against CodeQL, `lite-audit@0.1.3`, and historical regression invariants |
