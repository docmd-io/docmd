---
title: CLI Reference
description: Reference for docmd 0.11.1 CLI commands, flags, environment variables, and exit codes, including init, dev, build (--no-cache --strict), serve, doctor (workspace + lite-audit), validate, skills (install/status/remove), live (on-demand), deploy, migrate, mcp, add, and remove.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# CLI Reference

Full docs:
* CLI Commands: https://docs.docmd.io/reference/cli-commands/
* Production Server (`docmd serve`): https://docs.docmd.io/deployment/docmd-serve

## Installation {#installation}

```bash
# Install as dev dependency (Node.js >= 20 required)
npm install -D @docmd/core
pnpm add -D @docmd/core
yarn add -D @docmd/core
bun add -D @docmd/core

# Zero-install runner
npx @docmd/core <command> [options]
```

## Commands Overview {#commands}

| Command | Description |
| :--- | :--- |
| `docmd init` | Scaffold a new project: creates `docs/index.md`, `docmd.config.json`, `assets/`, and `package.json`. |
| `docmd dev` | Start local development server with HMR (`127.0.0.1:3000` by default; auto-increments port if busy). |
| `docmd build` | Compile production static site to `site/` (or configured `out` directory) using `.docmd/cache/build` incremental caching. |
| `docmd serve` | Build once and run the production HTTP server (Gzip/Deflate, security headers, `GET /healthz`, opt-in `POST /mcp` and `serve.actions`). |
| `docmd doctor` | Run pre-flight environment, workspace, route, asset, plugin, and `lite-audit@0.1.3` security diagnostics (`--fix`, `--json`). |
| `docmd validate` | Lint internal Markdown links, images, and container source references (`--json`, `--strict`). |
| `docmd skills` | Install, inspect, or remove AI agent skills (`install`, `status`, `remove`) across Claude Code, Codex, Cursor, Windsurf, Gemini CLI, and Copilot. |
| `docmd live` | Launch the browser-based Live Editor; auto-installs `@docmd/live` on demand on first run (`--build-only` emits bundle without starting server). |
| `docmd stop` | Terminate active `docmd dev` and `docmd serve` servers. |
| `docmd deploy` | Generate deployment configs for Cloudflare, Vercel, Netlify, Docker, GitHub Pages, nginx, or Caddy. |
| `docmd migrate` | Migrate from 20+ platforms (Docusaurus, MkDocs, VitePress, Starlight, Mintlify, GitBook, Nextra, and more) or upgrade legacy configs (`--auto`, `--from`, `--upgrade`, `--dry-run`). |
| `docmd mcp` | Start the Model Context Protocol (MCP) server over `stdio` (pure JSON-RPC 2.0, TUI banner suppressed). |
| `docmd add <name>` | Install an official plugin or template (`@docmd/plugin-*` / `@docmd/template-*`) and update config. |
| `docmd remove <name>` | Uninstall a plugin or template and remove its config entry. |

## Global Flags {#global-flags}

| Flag | Short | Env Var Equivalent | Description |
| :--- | :--- | :--- | :--- |
| `--config <path>` | `-c` | `DOCMD_CONFIG` | Path to config file (auto-discovers `docmd.config.json`, `.jsonc`, `.ts`, `.js`). |
| `--cwd <path>` | | | Override working directory before running the command. |
| `--host <address>` | | `DOCMD_HOST` | Network interface to bind (`127.0.0.1` default; use `0.0.0.0` for LAN or Docker). |
| `--port <number>` | `-p` | `DOCMD_PORT` / `PORT` | Server port (default: `3000`). |
| `--no-open` | | `DOCMD_NO_OPEN=true` | Never auto-open a browser window (always pass in CI, Docker, or AI agent sessions). |
| `--strict` | | `DOCMD_STRICT=true` | Fail build/validation with exit code `1` on any missing sourced file, asset, or broken link/container. |
| `--no-cache` | | | Bypass the `.docmd/cache/build` incremental cache and perform a clean full rebuild. |
| `--verbose` | `-V` | `DOCMD_VERBOSE=true` | Print detailed build, plugin, and package manager logs. |
| `--json` | | | Output machine-readable JSON (`validate`, `doctor`) and suppress TUI banner. |
| `--version` | `-v` | | Print installed `@docmd/core` version. |
| `--help` | `-h` | | Print CLI help. |

## Command-Specific Flags & Behaviour {#command-specific-flags}

### `init` {#init}

- `--force`: Overwrite existing `docmd.config.*` and starter files.
- `--yes` (`-y`): Answer "yes" to prompts in non-interactive or CI shells.

### `dev` {#dev}

- `--port <n>` (`-p`): Starting port (default `3000`; auto-increments if busy).
- `--host <address>`: Bind address (default `127.0.0.1`; pass `--host 0.0.0.0` to expose on LAN or containers).
- `--no-open`: Do not open the system browser on startup.

> **Tip for AI agents:** Always run `npx @docmd/core dev --no-open` (or set `DOCMD_NO_OPEN=true`) when starting the dev server from an automated shell.

### `build` {#build}

```bash
npx @docmd/core build
npx @docmd/core build --no-cache --strict
npx @docmd/core build --offline
```

- `--no-cache`: Bypass the `.docmd/cache/build` incremental page cache and run a full clean rebuild (also triggered by `--force`).
- `--strict`: Fail immediately if any sourced playground/embed script (`src="..."`), asset, or internal reference is missing.
- `--offline` (`DOCMD_OFFLINE=true`): Rewrite internal links to `.html` suffixes and bypass external network fetches for local `file://` browsing. Incompatible with SPA routing on web hosts.

### `serve` {#serve}

Builds the site once in production mode and serves it with Gzip/Deflate compression, hardened CSP/HSTS/Frame security headers, and zero file-watching overhead:

```bash
npx @docmd/core serve
npx @docmd/core serve --host 0.0.0.0 --port 8080
```

- `--host <address>`: Precedence is `--host` -> `DOCMD_HOST` -> `config.serve.host` -> `127.0.0.1`.
- `--port <number>` (`-p`): Precedence is `--port` -> `PORT` -> `config.serve.port` -> `3000`. Unlike `dev`, **`serve` exits with code `1` if the port is already in use**.
- Exposes `GET /healthz` (`503` with `Retry-After: 1` during initial build; `200` `{"status":"ok","version":"..."}` once ready).
- Supports opt-in `POST /mcp` (`serve.mcp.enabled: true`) and authenticated WebSocket plugin actions (`serve.actions.enabled: true`). See [deployment.md](./deployment.md).

### `doctor` {#doctor}

Runs non-destructive pre-flight diagnostics across your environment, single-project or multi-project workspace, plugins, and static security rules:

```bash
npx @docmd/core doctor
npx @docmd/core doctor --fix
npx @docmd/core doctor --json
```

- `--fix`: Automatically installs missing official `@docmd/plugin-*` or `@docmd/template-*` packages using your detected package manager.
- `--json`: Emits structured JSON diagnostics for CI pipelines (includes `workspace` and `securityAudit` blocks).
- **Workspace support:** When run at a workspace root (`workspace.projects`), inspects every member project and reports per-project document counts, warnings, and errors.
- **Security audit (`lite-audit@0.1.3`):** Scans documentation and config files for unsafe HTML/script patterns, leaked secrets, and security misconfigurations automatically.
- **Core checks:** Node.js version (`>=20`), OS/architecture, engine availability (`js`, `rust`, `python`), `src` directory, logo/favicon/banner paths, navigation routes against `.md`/`.mdx` files, missing plugins/templates, and custom plugin `onDoctorCheck` hooks.

### `validate` {#validate}

```bash
npx @docmd/core validate
npx @docmd/core validate --json
npx @docmd/core validate --strict
```

- `--json`: Outputs `{ "errors": [...] }` JSON and exits with code `1` if any errors are present.
- `--strict`: Enforces strict validation failure rules.

### `skills` {#skills}

Manages the bundled AI agent skills (`docmd-skills`, `docmd-writer`, `docmd-dev`):

```bash
npx @docmd/core skills install            # Auto-detect local AI agent dirs and install site + writer skills
npx @docmd/core skills install --global   # Install into global agent dirs (~/.claude, ~/.agents, etc.)
npx @docmd/core skills install --dev      # Include docmd-dev framework/plugin skill
npx @docmd/core skills install --all      # Install all 3 skills
npx @docmd/core skills status             # Show detected agent dirs and installed versions
npx @docmd/core skills remove             # Remove installed docmd skills
```

Shorthand filters are also supported: `docmd skills user`, `docmd skills writer`, and `docmd skills dev`.
Auto-detected directories include `.agents/skills` (Codex, Antigravity, Gemini CLI, OpenCode), `.claude/skills` (Claude Code), `.cursor/skills` (Cursor), `.github/skills` (GitHub Copilot), and `.windsurf/skills` (Windsurf).

### `live` {#live}

```bash
npx @docmd/core live
npx @docmd/core live --build-only
```

- `@docmd/live` is installed **on demand** on first invocation via `@docmd/runtime`, keeping `@docmd/core` ~18 MB leaner for sites that do not use the browser editor.
- `--build-only`: Compiles the standalone browser bundle without launching the local Live Editor server.

### `deploy` {#deploy}

```bash
npx @docmd/core deploy --cloudflare
npx @docmd/core deploy --vercel --netlify --docker --github-pages --nginx --caddy [--force]
```

| Target Flag | Generated Files |
| :--- | :--- |
| `--cloudflare` | `wrangler.jsonc`, `_headers`, `_redirects` |
| `--vercel` | `vercel.json` |
| `--netlify` | `netlify.toml` |
| `--docker` | `Dockerfile`, `.dockerignore` |
| `--github-pages` | `.github/workflows/deploy.yml` |
| `--nginx` | `nginx.conf` |
| `--caddy` | `Caddyfile` |

Generates deployment config files in the project root without pushing to cloud providers. Pass `--force` to overwrite existing files.

### `migrate` {#migrate}

```bash
npx @docmd/core migrate --auto
npx @docmd/core migrate --mkdocs
npx @docmd/core migrate --from docusaurus
npx @docmd/core migrate --upgrade --dry-run
```

- Supports **20+ platforms**: `--docusaurus`, `--mkdocs`, `--vitepress`, `--starlight`, `--mintlify`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.
- `--auto`: Auto-detect source platform in the current repository.
- `--from <platform>`: Pass the source platform name explicitly.
- `--upgrade`: Upgrade legacy `docmd` config keys in place.
- `--dry-run`: Preview migration changes without writing to disk.
- Calling `docmd migrate` with no source flag prints usage and exits with code `1`.

### `stop` {#stop}

- `--port <n>` (`-p`): Stop server on a specific port.
- `--force` (`-f`): Stop servers across standard ports (`3000`, `3001`, `8080`, `8081`).

### `mcp` {#mcp}

```bash
npx @docmd/core mcp
```

- Starts the Model Context Protocol server over `stdio` (JSON-RPC 2.0). TUI banners are automatically suppressed on `stdout` so MCP clients receive clean protocol frames. Serves tools plus `docmd://context/*` and live `docmd://skills/*` resources.

## Package Manager Auto-Detection {#package-manager-detection}

`docmd add`, `docmd remove`, `docmd doctor --fix`, `docmd live`, and pre-flight auto-install detect your package manager by lockfile:
1. `pnpm-lock.yaml` -> `pnpm`
2. `yarn.lock` -> `yarn`
3. `bun.lockb` -> `bun`
4. Fallback -> `npm`

## Exit Codes {#exit-codes}

- `0`: Success
- `1`: Build, validation, `serve` port/config, `migrate` missing-arg, or `doctor` error
- `2`: Configuration or usage error
- `3`: Fatal plugin error

## See Also {#see-also}

- [config.md](./config.md): `docmd.config.json` schema consumed by the CLI
- [deployment.md](./deployment.md): `docmd serve` and `docmd deploy` in detail
- [validation.md](./validation.md): `docmd validate` and `docmd doctor` CI workflows
- [api-user.md](./api-user.md): programmatic equivalents (`build`, `dev`, `serve`, `buildLive`) and MCP tools
