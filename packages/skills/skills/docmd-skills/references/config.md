---
title: Configuration Reference
description: Complete schema for docmd.config.json, .jsonc, .ts, and .js in docmd 0.11.1. Covers top-level template, theme palette/appearance/font, blog, layout.menubar, banners, navigation tags, workspace.switcher.showPath, cloud.assistant.thinking, 13 built-in i18n locales, versions, security, and serve.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Configuration Reference

Full docs:
* General Configuration: https://docs.docmd.io/configuration/overview
* Layout & UI Zones: https://docs.docmd.io/configuration/layout-ui
* Site Banners: https://docs.docmd.io/configuration/site-banner
* Security & HTML Policy: https://docs.docmd.io/configuration/security

Supported config files: `docmd.config.json`, `docmd.config.jsonc` (comments and trailing commas supported), `docmd.config.ts`, and `docmd.config.js`. For typed configs, import `defineConfig` and `DocmdConfig` from `@docmd/core` or `@docmd/api`.

## 1. Zero-Config Mode {#zero-config}

Without a config file, `docmd` auto-detects Markdown sources from `docs/`, `src/docs/`, `documentation/`, or the current directory, and sets up navigation, titles, search, TOC, and `public/` root asset copying automatically.

## 2. Core Top-Level Settings {#core-settings}

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `title` | `string` | `"Documentation"` | Site name shown in headers, browser `<title>`, and SEO metadata. |
| `description` | `string` | - | Fallback meta description for pages without frontmatter `description`. |
| `url` | `string` | `""` | Canonical production URL (for example `"https://docs.example.com"`). Required for sitemap, canonical links, and OpenGraph. |
| `src` | `string` | `"docs"` | Relative path to source Markdown/MDX directory. |
| `out` | `string` | `"site"` | Relative path for compiled static output. |
| `base` | `string` | `"/"` | Root URL base path for subpath hosting (for example `"/docs/"`). |
| `template` | `'default' \| 'classic' \| 'summer' \| string` | `'default'` | Active UI template (`"default"`, `"classic"`, `"summer"`, or any `@docmd/template-*` package). |
| `static` | `string \| string[] \| false` | Auto (`public/`) | Public static root assets pipeline. Copies top-level `public/` verbatim to the output root (`robots.txt`, `CNAME`, `.well-known/*`, `favicon.ico`). Pass custom path(s) or `false` to disable. |
| `exclude` | `string \| string[]` | `[]` | Gitignore-style globs excluded from builds, link validation, and MCP tools. `.gitignore` and `.docmdignore` are honoured automatically. |
| `engine` | `'js' \| 'rust' \| 'python'` | `'js'` | Processing engine: `'js'` (default), `'rust'` (`@docmd/engine-rust`), or `'python'` (`@docmd/engine-python`). |
| `strict` | `boolean` | `false` | Fail builds and validation on missing sourced files, broken links, or missing assets. |
| `minify` | `boolean` | `true` | Minify compiled HTML, CSS, and JS. |
| `autoTitleFromH1` | `boolean` | `true` | Use the page's first `# H1` as title when frontmatter `title` is omitted. |
| `autoNav` | `boolean` | `true` | Auto-generate sidebar navigation from the directory tree when `navigation` is omitted. |
| `favicon` | `string` | - | Path to site favicon (for example `"/assets/favicon.svg"`). |
| `variables` | `object \| string` | `{}` | Build-time and reactive client variables (or path to `./data/variables.json` / `.js`). See [variables.md](./variables.md). |
| `templates` | `Record<string, string>` | `{}` | Per-section glob-to-template overrides (for example `{ "blog/*": "summer" }`). |
| `blog` | `BlogConfig` | `{ enabled: true }` | Editorial blog settings (RSS 2.0 feed, recent-posts rail, share rail, chronological navigation). |
| `redirects` | `Record<string, string>` | `{}` | Map of old paths to new paths; emits static HTML meta-refresh redirect pages. |
| `notFound` | `{ title?, content? }` | Translated default | Custom 404 page heading and body text. |
| `workspace` | `WorkspaceConfig` | - | Multi-project portal configuration (`workspace.projects`, `workspace.switcher`). See [workspaces.md](./workspaces.md). |
| `cloud` | `CloudConfig` | - | Managed docmd Cloud Relay (`projectId`, `assistant`, `search`, `hosting`). |
| `plugins` | `Record<string, any>` | `{}` | Plugin configuration map. See [plugins.md](./plugins.md). |
| `serve` | `ServeConfig` | `{ host: "127.0.0.1", port: 3000 }` | Production HTTP server config for `docmd serve`. See [deployment.md](./deployment.md). |

> **Pre-render variable interpolation:** `docmd` interpolates `{{ variable }}` tokens inside config strings (such as `layout.banners.*.content`, `layout.footer.copyright`, `layout.footer.content`, and `title`) before rendering templates.

## 3. Template, Logo & Theme (`template`, `logo`, `theme`) {#logo-and-theme}

Use top-level `template` to pick the structural layout shell, and `theme` for colour palette, light/dark appearance, typography preset, and custom assets. Do not use retired keys such as `theme.name` or `@docmd/themes`.

```jsonc "docmd.config.json"
{
  "template": "default",          // "default" | "classic" | "summer" | "@docmd/template-*"
  "logo": {
    "light": "assets/images/logo-dark.png",  // Shown on light backgrounds
    "dark": "assets/images/logo-light.png",  // Shown on dark backgrounds
    "href": "/",                             // Internal route or external URL
    "alt": "Acme Docs",
    "height": "32px"
  },
  "theme": {
    "palette": "default",         // Built-in preset ("default", "indigo", "emerald", "amber", "rose", "slate", "sky", "ruby", "retro", "terracotta", "lagoon", "marigold") or custom token object
    "appearance": "system",       // "system" | "light" | "dark"
    "font": "default",            // "default" | "editorial" | "geometric" | "mono"
    "codeHighlight": true,
    "customCss": ["/assets/css/custom.css"], // Loaded at priority 15 (overrides template priority 10)
    "customJs": ["/assets/js/custom.js"]
  }
}
```

### Custom Palette Token Overrides

`theme.palette` also accepts a custom token object:

```jsonc "docmd.config.json"
{
  "theme": {
    "palette": {
      "accent": "#2563eb",
      "accentHover": "#1d4ed8",
      "accentDark": "#60a5fa",
      "accentHoverDark": "#93c5fd",
      "bg": "#ffffff",
      "bgDark": "#0b1120",
      "surface": "#f8fafc",
      "surfaceDark": "#111827"
    }
  }
}
```

## 4. Blog & Editorial Articles (`blog`) {#blog}

Pages with frontmatter `layout: article` participate automatically in the blog index, left recent-posts rail, chronological pagination, and RSS 2.0 feed:

```jsonc "docmd.config.json"
{
  "blog": {
    "enabled": true,              // Enable blog features globally (default: true)
    "title": "Acme Engineering",  // RSS feed title
    "description": "Release notes and deep dives.",
    "path": "/blog",              // Base blog path; RSS emitted at /blog/feed.xml
    "rss": true,                  // Auto-generate RSS 2.0 feed when articles exist
    "rssInFooter": true,          // Show RSS pill alongside llms.txt, OKF, and Sitemap
    "railLimit": 12,              // Max recent posts in left article rail
    "share": true,                // Sticky social share buttons on article pages
    "pageNavigation": true,       // Chronological Newer / Older navigation
    "articleList": true           // Show left recent-posts rail on article pages
  }
}
```

## 5. Layout, Menubar, Copy Widgets & Banners (`layout`) {#layout}

```jsonc "docmd.config.json"
{
  "layout": {
    "spa": true,                  // Instant client-side SPA routing (default: true)
    "transitions": true,          // Smooth cross-fade view transitions (set false for instant swaps)
    "titleSeparator": "-",        // Delimiter between page title and site title
    "titleAppend": true,          // Append site title to <title> (overridable in frontmatter)
    "focusMode": false,           // Distraction-free reading mode toggle & Alt+F shortcut
    "print": false,               // Print button in article action bar
    "copyCode": true,             // Copy button on fenced code blocks
    "pageNavigation": true,       // Previous / Next links at bottom of articles
    "breadcrumbs": true,          // Hierarchical breadcrumbs above article title
    "copyWidgets": {
      "enabled": true,            // Action bar above article content
      "raw": true,                // "Copy Markdown" button
      "context": true,            // "Copy Context" button formatted for LLMs
      "aiShare": true             // "Ask AI" share dropdown
    },
    "header": {
      "enabled": true
    },
    "menubar": {
      "enabled": true,
      "position": "top",          // "top" | "header"
      "left": [
        { "text": "Guides", "url": "/guides/", "icon": "book-open" },
        {
          "type": "dropdown",
          "text": "Ecosystem",
          "items": [
            { "text": "CLI", "url": "/reference/cli" },
            { "text": "GitHub", "url": "https://github.com/docmd-io/docmd", "external": true }
          ]
        }
      ],
      "right": [
        { "text": "Changelog", "url": "/changelog/" }
      ]
    },
    "sidebar": {
      "enabled": true,
      "collapsible": true,
      "defaultCollapsed": false
    },
    "optionsMenu": {
      "position": "header",       // "header" | "menubar" | "sidebar-top" | "sidebar-bottom"
      "components": {
        "search": true,
        "themeSwitch": true,
        "focusMode": true,
        "sponsor": "https://github.com/sponsors/docmd-io"
      }
    },
    "footer": {
      "style": "complete",        // "minimal" | "complete"
      "copyright": "© {{ docmd.buildYear }} My Project.",
      "description": "Documentation built with docmd.",
      "branding": true,
      "columns": [
        {
          "title": "Resources",
          "links": [{ "text": "GitHub", "url": "https://github.com/docmd-io/docmd", "external": true }]
        }
      ]
    }
  }
}
```

### Multi-Position Banners (`layout.banners` & `layout.banner`) {#banners}

Configure banners across `top`, `sidebar-top`, `sidebar-bottom`, `toc-top`, and `toc-bottom` (`layout.banner` is shorthand for `layout.banners.top`). Top bars default to `dismissible: true`; sidebar and TOC cards default to persistent (`dismissible: false`):

```jsonc "docmd.config.json"
{
  "layout": {
    "banners": {
      "top": {
        "content": "**docmd v{{ docmd.version }} is live!** Explore the release notes.",
        "type": "announcement",   // "info" | "success" | "warning" | "danger" | "announcement"
        "icon": "sparkles",
        "dismissible": true,      // Aliases: dismissable, closable
        "link": { "text": "Release Notes", "url": "/release-notes/" }
      },
      "toc-top": {
        "image": "/assets/sponsor.png",
        "alt": "Sponsor",
        "content": "**Support open source**",
        "link": { "text": "Sponsor", "url": "https://github.com/sponsors/docmd-io" }
      }
    }
  }
}
```

Suppress banners on a specific page by setting `banner: null` in page frontmatter.

## 6. Cloud Relay & Assistant (`cloud`) {#cloud}

Connect to managed docmd Cloud services without shipping provider API keys to the browser:

```jsonc "docmd.config.json"
{
  "cloud": {
    "projectId": "docmd_aiv77jc8ms8qtpvd",
    "assistant": {
      "enabled": true,
      "thinking": "low"           // boolean | "none" | "minimal" | "low" | "medium" | "high"
    }
  }
}
```

Set `"assistant": true` for defaults, or pass an object with `thinking` to control reasoning effort in `docmd-assistant`.

## 7. Markdown, Security & Cookie Consent (`markdown`, `security`, `cookie`) {#markdown-and-security}

```jsonc "docmd.config.json"
{
  "markdown": {
    "headingIds": "nested",           // "nested" (default) | "github"
    "breaks": true,                   // Convert single newlines to <br>
    "linkify": true,                  // Auto-convert bare URLs/domains into links
    "typographer": true,              // Smart quotes and dashes
    "linkifyDefaultScheme": "https"   // "https" (default) or "http"
  },
  "security": {
    "html": "allow",                  // "allow" (default) | "escape" | "strip"
    "strictLinkSanitizing": true,
    "allowedIframeHosts": ["youtube.com", "vimeo.com", "codesandbox.io"],
    "allowEnv": ["GITHUB_SHA", "VERCEL_ENV"] // Opt-in allowlist for {{ env.* }}
  },
  "cookie": {
    "enabled": true,
    "position": "bottom-right",       // "bottom" | "bottom-left" | "bottom-right" | "center"
    "message": "We use cookies to improve documentation analytics.",
    "acceptText": "Accept",
    "declineText": "Decline",
    "policyUrl": "/privacy/",
    "expiryDays": 180
  }
}
```

## 8. Navigation (`navigation` or `navigation.json`) {#navigation}

Navigation can live inline in `docmd.config.json` or in a per-locale/per-version `navigation.json` file. Items support `tag` (alias `badge`) for status or HTTP method labels:

```jsonc "docmd.config.json"
{
  "navigation": [
    { "title": "Quick Start", "path": "/", "icon": "zap" },
    {
      "title": "API Reference",
      "icon": "code",
      "collapsible": true,
      "children": [
        { "title": "List Users", "path": "/api/list-users", "tag": "GET" },
        { "title": "Create User", "path": "/api/create-user", "tag": { "text": "POST", "color": "info" } }
      ]
    },
    { "title": "GitHub", "path": "https://github.com/docmd-io/docmd", "icon": "github", "external": true }
  ]
}
```

## 9. Internationalisation (`i18n`) & Versioning (`versions`) {#i18n-and-versions}

Built-in UI strings ship for **13 languages**: `en`, `de`, `es`, `fr`, `it`, `ja`, `ko`, `nl`, `pt-BR`, `ru`, `tr`, `uk`, `zh` (plus automatic `dir="rtl"` on `<html>` for `ar`, `he`, `fa`, `ur`, `dv`, `ps`, `yi`).

```jsonc "docmd.config.json"
{
  "i18n": {
    "default": "en",
    "position": "options-menu",
    "locales": [
      { "id": "en", "label": "English" },
      { "id": "de", "label": "Deutsch" },
      { "id": "pt-BR", "label": "Português (Brasil)" }
    ]
  },
  "versions": {
    "current": "v11",
    "position": "sidebar-top",
    "all": [
      { "id": "v11", "dir": "docs/v11", "label": "v0.11 (Latest)" },
      {
        "id": "v10",
        "dir": "docs/v10",
        "label": "v0.10",
        "banners": {
          "top": { "content": "You are viewing v0.10 docs.", "type": "warning", "dismissible": false }
        }
      }
    ]
  }
}
```

## 10. Workspaces & Production Server (`workspace`, `serve`) {#workspace-and-serve}

```jsonc "docmd.config.json"
{
  "workspace": {
    "switcher": {
      "enabled": true,
      "position": "sidebar-top",
      "showPath": false           // Default: false; set true to show URL prefix beside title
    },
    "projects": {
      "Core": [
        { "title": "Main Docs", "prefix": "/", "src": "packages/docs" }
      ]
    }
  },
  "serve": {
    "host": "127.0.0.1",
    "port": 3000,
    "actions": {
      "enabled": false,
      "origins": ["https://docs.example.com"],
      "identityHeader": "x-auth-request-email"
    },
    "mcp": {
      "enabled": false,
      "origins": []
    }
  }
}
```

## 11. Legacy Key Auto-Mapping {#backwards-compatibility}

`normalizeConfig()` still maps legacy keys during transitions, but you should run `npx @docmd/core migrate --upgrade` to modernise them in place:
- `siteTitle` -> `title`, `siteUrl` / `baseUrl` -> `url`, `srcDir` -> `src`, `outputDir` -> `out`
- `theme.template` / `theme.name` -> top-level `template` and `theme.palette`
- Root `customCss` / `customJs` -> `theme.customCss` / `theme.customJs`
- Root `htmlPolicy` or `security.htmlPolicy` -> `security.html`
- Root `focusMode`, `print`, `copyCode`, `pageNavigation` -> `layout.*`
- Root `projects` -> `workspace.projects`

## See Also {#see-also}

- [workspaces.md](./workspaces.md): multi-project portals, inheritance, and hidden showcase projects
- [variables.md](./variables.md): `variables` block and `{{ ... }}` interpolation inside config and Markdown
- [plugins.md](./plugins.md): configuring all 12 built-in and 4 optional plugins
- [deployment.md](./deployment.md): `serve`, `static` (`public/`), redirects, and hosting providers
- [cli.md](./cli.md): CLI flags and environment variables
