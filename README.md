<div align="right">
  <sup>
    <b>EN</b> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>Documentation for humans and AI agents.</b><br/>
    Open-source Markdown compiler generating static docs, offline vector search,<br/>
    <code>llms.txt</code>, OKF graphs, and an IDE MCP server from one source.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="monthly downloads"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub stars"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="MIT licence"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Website</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Documentation</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Live Editor</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Blog</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Discussions</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="docmd documentation preview" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Quick Start

Run `docmd` in any directory of Markdown files (requires **Node.js 20+**):

```bash
npx @docmd/core dev
```

Open `http://127.0.0.1:3000`. Routes, navigation, search, and metadata are inferred directly from your folder structure.

Build for production:

```bash
npx @docmd/core build
```

Deploy the static output to Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker, or air-gapped `file://` environments (`docmd build --offline`).

### Let Your AI Agent Set It Up

Load official `docmd` skills and launch your coding agent in one command, even before installing `@docmd/core`:

```bash
npx docmd-skills --claude
```

Predefined agent flags (works with both `npx docmd-skills` and `npx @docmd/core`):

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Pass a starting task (`npx docmd-skills --codex "Set up docs"`) or `--raw` for a blank session. Using another agent? Run `npx docmd-skills` (auto-detects `.agents/skills`) or `npx docmd-skills <target-dir>`.

<details>
  <summary><b>Global install and Docker</b></summary>

<br/>

Install globally:

```bash
npm install -g @docmd/core
# or: pnpm add -g @docmd/core
```

Run with Docker (`docmd serve` is the default entrypoint with `/healthz`):

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## One Source. Every Surface.

Edit a single Markdown tree to compile every human-facing and machine-readable knowledge surface in one build:

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Read the full comparison with other documentation tools →](https://docs.docmd.io/comparison/)**

## Capabilities

* **0 KB client framework JS:** Compiles to static HTML with SPA navigation, sub-50 ms incremental rebuilds via `.docmd/` caching, and pluggable Markdown engines in JavaScript (`@docmd/engine-js`), native Rust (`@docmd/engine-rust`), or Python (`@docmd/engine-python`).
* **Minimal Default UI & extensible templates:** Ships with a clean Default UI alongside Classic and Summer, switchable colour palettes, and five page layouts (`doc`, `reference`, `article`, `landing`, `blank`). Templates follow a standard npm package contract so you can author and publish your own.
* **20 built-in Markdown containers:** Callouts (with VitePress and Docusaurus aliases), code groups, diffs, file trees, API parameters, colour blocks, preview tiles, tabs, steps, Mermaid diagrams, blog indexes with RSS/Atom feeds, and an interactive OpenAPI 3.x API Console.
* **Private offline search & native AI stack:** In-browser hybrid BM25 + Int8 vector search (`3.2 KB` client), `llms.txt` and `llms-full.txt` streams, Open Knowledge Format (OKF) YAML graphs, local stdio and HTTP MCP server (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`), and `docmd skills`.
* **Built for scale & offline delivery:** Multi-project workspaces with grouped switchers, versioned docs with tags, locale-aware i18n with RTL and missing-page fallbacks, self-contained `file://` builds (`--offline`), and deep project auditing via `docmd doctor` powered by `lite-audit`.

**[Explore templates and authoring →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Command | Description |
| :--- | :--- |
| `docmd dev` | Start the local dev server with live reload |
| `docmd build` | Compile static site, search index, and AI surfaces |
| `docmd serve` | Build once and serve in production with `/healthz`, optional HTTP MCP, and actions |
| `docmd doctor` | Audit configs, broken links, assets, leaked secrets, and security issues (`--fix`) |
| `docmd skills` | Install or manage official AI coding agent skills |
| `docmd live` | Launch the browser-based Live Editor |
| `docmd mcp` | Run the Model Context Protocol server over local stdio |
| `docmd migrate` | Migrate from 20 supported documentation platforms (`--auto`, `--dry-run`) |
| `docmd deploy` | Generate presets for Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX, or Caddy |
| `docmd add / remove` | Install or remove plugins and templates |
| `docmd init / validate / stop` | Scaffold config, validate links, or stop background servers |

**[View all CLI commands →](https://docs.docmd.io/reference/cli-commands/)**

## Plugins

Core plugins are built in; optional plugins install on demand with `docmd add <name>`.

| Plugin | Tier | Purpose |
| :--- | :---: | :--- |
| `search` | Core | Offline BM25 and Int8 semantic vector search |
| `ai` | Core | Grounded RAG assistant via local Ollama, custom backend, or Cloud Relay |
| `openapi` | Core | OpenAPI 3.x reference pages and interactive API Console |
| `mermaid` | Core | Diagram rendering with zero-overhead lazy loading |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt`, and Open Knowledge Format bundles |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, canonical URLs, `sitemap.xml`, and 8 analytics providers |
| `git` | Core | Commit history, contributors, and last-updated timestamps |
| `playground` | Optional | Interactive in-browser code sandboxes |
| `mdx` | Optional | JSX container syntax compiled statically inside Markdown |
| `math` | Optional | KaTeX and LaTeX mathematical typesetting |
| `pwa` | Optional | Progressive Web App manifest and offline service worker |
| `threads` | Optional | Inline documentation discussions *(by @svallory)* |

**[Build your own plugin →](https://docs.docmd.io/development/building-plugins/)**

## AI Assistant & Cloud Relay

The built-in RAG assistant answers questions grounded directly in your documentation and cites exact passages. Connect it to a local Ollama instance or your own backend, or use **Cloud Relay** for encrypted BYOK streaming on static hosts without exposing API keys in the browser:

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay is free to use with your own provider key; model usage is billed directly by your chosen AI provider.

**[Set up Cloud Relay →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[Read AI Assistant documentation →](https://docs.docmd.io/plugins/ai/)**

## Migration

Move an existing documentation site from any of **20 supported platforms** while keeping your Markdown files, static assets, and URLs intact:

```bash
# Auto-detect the platform in the current directory
npx @docmd/core migrate --auto

# Or pass a platform flag explicitly (add --dry-run to preview changes)
npx @docmd/core migrate --<platform>
```

Supported flags: `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Read the migration guide →](https://docs.docmd.io/migration/overview/)**

## Configuration & API

Configuration is optional. Add `docmd.config.json` (or `.ts` / `.js`) when you need custom navigation, templates, workspaces, versions, or locales:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Use the programmatic API in Node.js scripts or CI pipelines (ESM and CommonJS):

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Configuration reference →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Node API reference →](https://docs.docmd.io/development/node-api-reference/)**

## Sponsors

`docmd` is MIT-licensed and independently maintained. The compiler, official plugins, and standalone micro-libraries (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) are open source with no paywalled compiler features.

If your team relies on `docmd`, consider [sponsoring development on GitHub](https://github.com/sponsors/docmd-io). Sponsors are credited here and on [docmd.io](https://docmd.io).

## Community

* **Documentation:** [docs.docmd.io](https://docs.docmd.io)
* **Discussions:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Issues:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Contributing:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Security:** [SECURITY.md](.github/SECURITY.md)

## Licence

MIT Licence. See [LICENSE](LICENSE) for details.