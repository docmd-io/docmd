---
title: Plugins Reference
description: Configuration reference for all 12 core built-in plugins and 4 optional plugins in docmd 0.11.1, including 8-provider analytics, docmd-search@0.2.1 (MiniSearch + Arctic-XS/Granite 97M Int8 & BYOM), AI (docmd-assistant@0.1.26 + aiplug@0.3.2 + cloud.assistant.thinking), OpenAPI Live/Mock console, Threads (with pt-BR), and Iconify.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Plugins Reference

## 1. Plugin Architecture & Batch Pre-Flight Auto-Install

`docmd 0.11.1` organises official plugins into two tiers:

1. **12 Core Built-in Plugins** (pre-installed with `@docmd/core`, zero installation needed):
   `search`, `ai`, `seo`, `sitemap`, `analytics`, `llms`, `okf`, `mermaid`, `openapi`, `git`, `playground`, `mdx`
2. **4 Optional Plugins** (install via CLI or automatically during build pre-flight):
   `math`, `pwa`, `threads`, `iconify`

### Batch Pre-Flight Auto-Install

When you reference any official optional plugin (`math`, `pwa`, `threads`, `iconify`), external template (`@docmd/template-*`), native engine (`@docmd/engine-rust`, `@docmd/engine-python`), or semantic search peer dependencies (`docmd-search`, `@huggingface/transformers`, `onnxruntime-node`) in `docmd.config.json`, `docmd` detects all missing packages during pre-flight and installs them in a **single batched package-manager operation** (`pnpm` -> `yarn` -> `bun` -> `npm`) before starting the build.

Manage optional plugins explicitly via the CLI:

```bash
npx @docmd/core add math pwa threads iconify
npx @docmd/core remove math
```

### Disabling Any Core Plugin

Disable any default plugin by setting it to `false`:

```json "docmd.config.json"
{
  "plugins": {
    "okf": false,
    "llms": false
  }
}
```

---

## 2. Core Built-in Plugins (12)

### 1. `search` (`@docmd/plugin-search`)

Offline-first keyword search powered by **MiniSearch** is enabled by default with zero cloud dependencies. Opt into hybrid keyword + neural semantic vector search powered by **`docmd-search@0.2.1`** with Int8 quantised ONNX embeddings and Bring Your Own Model (BYOM) support:

| Model Preset | Model ID | Size (`q8`) | Best For |
| :--- | :--- | :--- | :--- |
| **English (Default)** | `Snowflake/snowflake-arctic-embed-xs` | `~22 MB` | Fast English technical documentation |
| **Multilingual + Code** | `onnx-community/granite-embedding-97m-multilingual-r2-ONNX` | `~93 MB` | Multilingual docs (200+ languages, 52 enhanced + code, 32k context) |
| **BYOM (Custom)** | Any Hugging Face ONNX repo ID or local path | Custom | Regional or domain-specific models (auto-detects dimensions) |

```jsonc "docmd.config.json"
{
  "plugins": {
    "search": {
      "semantic": true,                                            // Enable MiniSearch + Int8 semantic vectors
      "model": "Snowflake/snowflake-arctic-embed-xs",              // Or Granite 97M / any HF ONNX model (BYOM)
      "showConfidence": true,                                      // Match score badge in search modal
      "showFilters": true,                                         // Tag/type filter pills
      "chunkSize": 500,                                            // Characters per vector chunk
      "chunkOverlap": 50                                           // Overlap between adjacent chunks
    }
  }
}
```

- Exposes `window.docmdSearch.search(query, { mode: 'hybrid' | 'keyword' | 'semantic', limit: 10 })` in the browser.
- Emits per-locale MiniSearch indexes and quantised vector chunks under `_docmd-search/`.

---

### 2. `ai` (`@docmd/plugin-ai`)

Interactive in-page documentation assistant powered by **`docmd-assistant@0.1.26`** and **`aiplug@0.3.2`**, featuring autonomous browser tools (`get_site_structure`, `search_documentation`, `read_documentation_page`, `navigate_to_page`, `copy_code_snippet`) and multi-project workspace RAG. Opt-in at the engine level so bare builds ship zero AI client assets unless configured.

#### Mode A: Managed docmd Cloud Relay (`cloud.projectId`)

Zero provider API keys in client code; streams via SSE from docmd Cloud:

```jsonc "docmd.config.json"
{
  "cloud": {
    "projectId": "docmd_aiv77jc8ms8qtpvd",
    "assistant": {
      "enabled": true,
      "thinking": "low"        // boolean | "none" | "minimal" | "low" | "medium" | "high"
    }
  },
  "plugins": {
    "ai": {
      "position": "bottom-center", // "bottom-center" | "bottom-right" | "bottom-left"
      "greeting": "Hi! Ask me anything about the docs.",
      "placeholder": "Ask a question...",
      "suggestions": [
        "How do I configure workspaces?",
        "How do I deploy with Cloudflare?"
      ],
      "contextLimit": 5,
      "allowExternalUrls": false
    }
  }
}
```

#### Mode B: Self-Hosted / BYOK (`aiplug@0.3.2`)

Connect directly to OpenAI, Anthropic, Google Gemini, Groq, Ollama, or custom OpenAI-compatible endpoints:

```jsonc "docmd.config.json"
{
  "plugins": {
    "ai": {
      "provider": "openai",        // "openai" | "anthropic" | "gemini" | "groq" | "ollama" | "custom"
      "model": "gpt-4o-mini",
      "endpoint": "https://api.example.com/v1",
      "thinking": false,           // boolean | "none" | "minimal" | "low" | "medium" | "high"
      "systemPrompt": "Answer strictly using the provided documentation context.",
      "rateLimit": { "maxRequests": 10, "windowMs": 60000 }
    }
  }
}
```

---

### 3. `seo` (`@docmd/plugin-seo`)

Generates Open Graph, Twitter Cards, canonical URLs, AI crawler directives, and automatic Schema.org JSON-LD (`Organization`, `WebSite`, `BreadcrumbList`, plus per-page frontmatter `ldJson`):

```jsonc "docmd.config.json"
{
  "plugins": {
    "seo": {
      "titleTemplate": "%s - Acme Docs",
      "description": "Official documentation for Acme Platform.",
      "ogImage": "/assets/og-default.png",
      "twitterHandle": "@acmedev",
      "aiBots": true,
      "organization": {
        "name": "Acme Inc.",
        "url": "https://acme.example.com",
        "logo": "https://docs.acme.example.com/assets/logo.png"
      }
    }
  }
}
```

---

### 4. `sitemap` (`@docmd/plugin-sitemap`)

Generates `sitemap.xml` at build time (automatically respects `noindex: true`, `i18n` locales, and canonical `url`):

```jsonc "docmd.config.json"
{
  "plugins": {
    "sitemap": {
      "hostname": "https://docs.example.com",
      "changefreq": "weekly",
      "priority": 0.8
    }
  }
}
```

---

### 5. `analytics` (`@docmd/plugin-analytics`)

Built-in telemetry supporting **8 modern analytics providers** (plus legacy Google Universal Analytics `googleUA` compatibility), strict ID/URL validation against script injection, SPA route tracking, and optional automatic search/interaction event hooks (`autoEvents`, `trackSearch`):

| Provider Key | Service | Required Field(s) |
| :--- | :--- | :--- |
| `googleV4` | Google Analytics 4 | `measurementId` (`G-...`) |
| `plausible` | Plausible Analytics | `domain` (optional self-hosted `src`) |
| `umami` | Umami | `websiteId` (optional `src`, `domains`) |
| `cloudflare` | Cloudflare Web Analytics | `token` |
| `posthog` | PostHog | `apiKey` (`phc_...`, optional `apiHost`) |
| `fathom` | Fathom Analytics | `siteId` (optional `src`) |
| `simpleAnalytics` | Simple Analytics | `true` or `{ enabled: true, ... }` |
| `clarity` | Microsoft Clarity | `projectId` |

```jsonc "docmd.config.json"
{
  "plugins": {
    "analytics": {
      "googleV4": { "measurementId": "G-XXXXXXXXXX" },
      "plausible": { "domain": "docs.example.com" },
      "umami": { "websiteId": "uuid-here", "src": "https://analytics.example.com/script.js" },
      "cloudflare": { "token": "abcdef1234567890" },
      "posthog": { "apiKey": "phc_xxxxxxxxxxxxxxxx", "apiHost": "https://us.i.posthog.com" },
      "fathom": { "siteId": "ABCDEFGH" },
      "simpleAnalytics": true,
      "clarity": { "projectId": "abc123def" },
      "autoEvents": true,
      "trackSearch": true
    }
  }
}
```

---

### 6. `llms` (`@docmd/plugin-llms`)

Generates `/llms.txt` (structured navigation index) and `/llms-full.txt` (complete concatenated corpus) for AI coding assistants:

```jsonc "docmd.config.json"
{
  "plugins": {
    "llms": {
      "fullText": true,
      "prompt": "Prefer @docmd/core v0.11.1 schema and explicit ::: /type container closers.",
      "sections": true
    }
  }
}
```

Exclude an individual page with `llms: false` in frontmatter.

---

### 7. `okf` (`@docmd/plugin-okf`)

Enabled by default. Compiles your documentation into an **Open Knowledge Framework (OKF)** machine-readable bundle inside `<out>/okf/`:

- `okf/okf.yaml`: Manifest of site metadata, concepts, versions, and entrypoints.
- `okf/concepts/<slug>.md`: Normalised concept documents with merged `tags` + `keywords` and semantic `type`.
- `okf/_meta/bundle.json`: Indexed knowledge bundle (with inter-document relationship graph when `graph: true`).

```jsonc "docmd.config.json"
{
  "plugins": {
    "okf": {
      "enabled": true,
      "graph": true,
      "localeStrategy": "default-only", // "default-only" | "folders"
      "defaultType": "concept"
    }
  }
}
```

---

### 8. `mermaid` (`@docmd/plugin-mermaid`)

Bundled locally via an offline IIFE build (zero external CDN requests, works over `file://`):

```jsonc "docmd.config.json"
{
  "plugins": {
    "mermaid": {
      "theme": "default",
      "darkTheme": "dark",
      "zoom": true
    }
  }
}
```

---

### 9. `openapi` (`@docmd/plugin-openapi`)

Renders OpenAPI 3.0 / 3.1 references with collapsible operations, parameter tables, schema constraints, and an interactive **Live / Mock API Console**.

- **Mock Mode:** Instantly returns realistic responses generated from the spec's 2xx examples without network access (selected automatically when no live non-example server is configured).
- **Live Mode:** Sends real HTTP requests from the browser against the servers declared in the spec with editable path/query/header parameters and request bodies.
- **Authoring:** Supports both ```` ```openapi ```` fences and `::: openapi` containers, including single-endpoint filtering (`::: openapi ./spec.yaml POST /v1/users /:::`). Assets load conditionally only on pages containing OpenAPI specs.

```jsonc "docmd.config.json"
{
  "plugins": {
    "openapi": {
      "info": true,
      "collapsible": true,
      "download": true
    }
  }
}
```

---

### 10. `git` (`@docmd/plugin-git`)

Extracts last-updated timestamps, contributor avatars, commit history, and "Edit this page" links (accelerated by Rust/Python batch git log when available):

```jsonc "docmd.config.json"
{
  "plugins": {
    "git": {
      "repo": "https://github.com/org/repo",
      "branch": "main",
      "dir": "docs",
      "editLink": true,
      "lastUpdated": true,
      "commitHistory": true,
      "maxCommits": 5,
      "dateFormat": "YYYY-MM-DD"
    }
  }
}
```

---

### 11. `playground` (`@docmd/plugin-playground`)

Interactive browser code playground engine for `::: playground` and ```` ```js playground ```` blocks (0 KB overhead on pages without playgrounds). See [formatting.md](./formatting.md).

```jsonc "docmd.config.json"
{
  "plugins": {
    "playground": {
      "enabled": true,
      "defaultLayout": "stacked" // "stacked" | "split"
    }
  }
}
```

---

### 12. `mdx` (`@docmd/plugin-mdx`)

Zero-config build-time JSX compilation powered by `@docmd/lite-mdx`. Enabled by default for `.mdx` and `.md` files with zero React client runtime.

---

## 3. Optional Plugins (4)

Install via `npx @docmd/core add <name>` or declare directly in `docmd.config.json` (auto-installed during pre-flight).

### 1. `math` (`@docmd/plugin-math`)

Server-side KaTeX math rendering for inline `$E = mc^2$` and block `$$ ... $$` equations:

```jsonc "docmd.config.json"
{
  "plugins": {
    "math": {
      "strict": false,
      "macros": { "\\RR": "\\mathbb{R}" }
    }
  }
}
```

### 2. `pwa` (`@docmd/plugin-pwa`)

Generates a Web App Manifest (`manifest.webmanifest`) and offline Service Worker (`sw.js`):

```jsonc "docmd.config.json"
{
  "plugins": {
    "pwa": {
      "name": "Acme Documentation",
      "shortName": "Acme Docs",
      "themeColor": "#2563eb",
      "backgroundColor": "#0f172a"
    }
  }
}
```

### 3. `threads` (`@docmd/plugin-threads`)

Inline contextual discussion threads and review annotations stored directly in your repository (`src/.threads/`). Ships full localised UI strings across all **13 built-in locales including `pt-BR`**.

- **Live Server Requirement:** Sets `requiresLiveServer: true`. Interactive commenting activates automatically during `docmd dev` or under `docmd serve` with `serve.actions.enabled: true`. Static `docmd build` output remains read-only or hidden unless `readonly: true` is set.

```jsonc "docmd.config.json"
{
  "plugins": {
    "threads": {
      "author": "Jane Doe",
      "readonly": false
    }
  }
}
```

### 4. `iconify` (`@docmd/plugin-iconify`)

Build-time SVG resolver for 200,000+ Iconify icons via `icon:iconify:<set>:<name>` or `::: icon iconify:<set>:<name> /:::` (zero runtime CDN fetches):

```jsonc "docmd.config.json"
{
  "plugins": {
    "iconify": {
      "defaultSet": "mdi"
    }
  }
}
```
