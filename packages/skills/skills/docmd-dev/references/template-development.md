---
title: Template Development
description: Guide to building custom docmd templates with defineTemplate, 12 EJS slots, palettes/fonts/paletteCss metadata, retired @docmd/themes architecture, top-level config.template resolution, and CSS cascade rules.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Template Development

Full docs:
- Building Templates: https://docs.docmd.io/development/building-templates
- Theming & Templates: https://docs.docmd.io/theming/templates
- Building Plugins: https://docs.docmd.io/development/building-plugins

## What a Template Is {#what-a-template-is}

A template is a **plugin with the exclusive `template` capability** (`capabilities: ['template']`) that ships one or more `.ejs` slot overrides (`templates[]`), an optional CSS/JS bundle (`templateAssets[]`), and optional `palettes`, `fonts`, and `paletteCss` metadata on its descriptor. Templates re-skin the site without forking `@docmd/ui`.

**`@docmd/themes` is retired in v0.11+.** Palettes now live directly alongside the template that owns them:
- **Default Template v2 (`@docmd/ui`)**: Ships 7 built-in palettes (`default`, `slate`, `indigo`, `emerald`, `amber`, `rose`, `violet`) in `docmd-palettes.css`.
- **Classic (`@docmd/template-classic`)**: Ships `default`, `sky`, `ruby`, `retro` in `classic-palettes.css`, plus `fonts: ['default', 'editorial', 'mono', 'geometric']`.
- **Summer (`@docmd/template-summer`)**: Ships `default`, `terracotta`, `lagoon`, `marigold` in `summer-palettes.css`, plus `fonts: ['default', 'editorial', 'mono', 'geometric']`.

Templates are **not** stacks: only one template is active per page/slot. Use `pages` and `exclude` globs on slot entries or `config.templates` to scope different templates to different sections.

## Package Structure & `package.json` {#template-structure}

```text
@docmd/template-foo/
├── package.json          # name: "@docmd/template-foo", docmd.kind: "template"
├── src/
│   └── index.ts          # default export via defineTemplate(...)
├── templates/            # .ejs files (only the slots you override)
│   ├── layout.ejs
│   ├── 404.ejs
│   ├── toc.ejs
│   └── partials/
│       ├── menubar.ejs
│       └── footer.ejs
└── assets/
    ├── css/
    │   ├── foo.css
    │   └── foo-palettes.css
    └── js/foo.js
```

Every template's `package.json` must include both the `docmd` manifest block **and** the `"default"` condition in `exports["."]`:

```json "package.json"
{
  "name": "@docmd/template-foo",
  "version": "0.11.1",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "default": "./dist/index.js"
    }
  },
  "dependencies": {
    "@docmd/api": "^0.11.1"
  },
  "peerDependencies": {
    "@docmd/core": ">=0.11.0"
  },
  "docmd": {
    "key": "foo",
    "kind": "template",
    "displayName": "Foo",
    "tagline": "Short one-line description for catalogues and docmd doctor.",
    "capabilities": ["template"]
  }
}
```

## Authoring with `defineTemplate`, `palettes`, `fonts` & `paletteCss` {#declaring-slot-overrides}

Use `defineTemplate` from `@docmd/api`. It provides full TypeScript checking and automatically ensures `'template'` is present in `plugin.capabilities`. The `template` capability is **exclusive**: a template package cannot declare lifecycle capabilities (`head`, `build`, `post-build`, etc.).

```typescript "src/index.ts"
import { fileURLToPath } from 'node:url';
import { defineTemplate } from '@docmd/api';

const here = import.meta.url;
const pathOf = (rel: string) => fileURLToPath(new URL(rel, here));

export default defineTemplate({
  plugin: {
    name: 'template-foo',
    version: '0.11.1',
    capabilities: ['template'],
    palettes: ['default', 'cobalt', 'sand'],
    fonts: ['default', 'editorial', 'mono', 'geometric'],
    // Auto-loaded at maxTemplateCssPriority + 1 ONLY when a non-default palette or font is active
    paletteCss: pathOf('../assets/css/foo-palettes.css'),
  },
  templates: [
    { type: 'layout',       templatePath: pathOf('../templates/layout.ejs') },
    { type: '404',          templatePath: pathOf('../templates/404.ejs') },
    { type: 'toc',          templatePath: pathOf('../templates/toc.ejs') },
    { type: 'menubar',      templatePath: pathOf('../templates/partials/menubar.ejs') },
    { type: 'footer',       templatePath: pathOf('../templates/partials/footer.ejs') },
    { type: 'options-menu', templatePath: pathOf('../templates/partials/options-menu.ejs') },
  ],
  templateAssets: [
    {
      type: 'css',
      path: pathOf('../assets/css/foo.css'),
      priority: 10, // 10 = user-overridable default; 25 = opinionated skin (like Summer)
      position: 'head',
    },
    {
      type: 'js',
      path: pathOf('../assets/js/foo.js'),
      priority: 10,
      position: 'body',
    },
  ],
});
```

Use `import.meta.url` (never `__dirname` alone in ESM) and copy `templates/` and `assets/` into `dist/` during build (mirror `packages/templates/summer/scripts/copy-assets.mjs` or `packages/templates/classic`).

### How `palettes`, `fonts` and `paletteCss` Work

- `palettes`: Lists the colour palette keys supported by the template (used by `docmd` for config validation, `docmd doctor`, and palette discovery).
- `fonts`: Lists the typography preset keys supported by the template.
- `paletteCss`: Path to a single lightweight stylesheet containing `[data-palette="..."]` and `[data-font="..."]` token overrides. docmd loads `paletteCss` automatically at `maxTemplateCssPriority + 1` **only** when the site activates a non-default palette or font, keeping default builds lean.

## The 12 Supported Slots (`TemplateSlot`) {#the-12-supported-slots}

Slots not provided by your template automatically fall back to `@docmd/ui`'s default `.ejs` files:

| Slot | What it controls |
|:--|:--|
| `layout` | Full HTML shell (`<html>`, `<head>`, `<body>`, surrounding widgets, `docmd-runtime.js` injection) |
| `404` | Standalone not-found page |
| `toc` | Right-rail "On This Page" table of contents |
| `navigation` | Sidebar / primary navigation tree |
| `footer` | Page-level footer (links, copyright, branding) |
| `menubar` | Top horizontal bar (logo, links, search trigger, actions) |
| `options-menu` | Theme switch, Focus Mode (`Alt+F`), print button, language switcher, search trigger |
| `project-switcher` | Multi-project workspace dropdown |
| `version-dropdown` | Documentation version switcher |
| `language-switcher` | i18n locale switcher (supports all 13 UI locales including `pt-BR`, plus RTL `dir="rtl"` for `ar`) |
| `banner` | Multi-position site/section announcements (`top`, `header`, `sidebar-top`, `sidebar-bottom`, `toc-top`, `toc-bottom`, `footer`) |
| `cookie-consent` | Opt-in cookie consent bar/modal |

> `noStyle: true` (and `layout: blank`) pages are **not** a template slot: they always render via `@docmd/ui`'s `templates/no-style.ejs`.

### Common EJS Locals in `layout.ejs` {#ejs-locals}

| Local | Description |
|:--|:--|
| `config` | Normalised site configuration |
| `frontmatter` | Per-page YAML frontmatter (including `layout`: `doc`, `reference`, `article`, `landing`, `blank`) |
| `relativePathToRoot` | Relative prefix to site root (`./`, `../`, etc.); always use for portable asset/page links |
| `renderIcon(name, opts)` | Renders bundled Lucide SVGs (or Iconify SVGs when `@docmd/plugin-iconify` is active) |
| `t(key, params?)` | Localised UI string lookup across all 13 locales (`en`, `es`, `fr`, `de`, `ja`, `zh`, `zh-TW`, `hi`, `ko`, `ru`, `tr`, `ar`, `pt-BR`) |
| `buildRelativeUrl(url)` | Resolves a URL relative to the current page |
| `pageTitle`, `siteTitle`, `appearance` | Pre-computed page and theme strings |
| `_template` | Resolved template metadata (`{ templatePath, source, pluginName, type }`) |

If your template overrides `layout.ejs`, preserve:
- `window.DOCMD_SITE_ROOT` injection (required by `@docmd/plugin-search` on versioned base paths).
- `docmd-runtime.js` script loading (required for reactive `{{ user.* }}` variables and Playgrounds).
- Immediate syntax-highlight theme stylesheet binding in `<head>` to prevent unstyled code flash on initial load.
- `docmd-spa-scope` compatibility so SPA transitions swap content cleanly without re-executing inline body scripts.

## Per-Slot Scope: `pages`, `exclude`, `priority` {#per-slot-scope}

Each `templates[]` entry accepts optional `pages`, `exclude`, and `priority`:

```typescript
{
  type: 'toc',
  templatePath: pathOf('../templates/toc-blog.ejs'),
  pages: ['blog/*', '/blog.html'],
  exclude: ['blog/legacy/*'],
  priority: 10,
}
```

`exclude` is evaluated **before** `pages` against the post-build page path (e.g. `/guide/intro.html`).

## Asset Priority Chain & CSS Rules {#asset-priority-chain}

Lower priority numbers load first; higher numbers load later and win CSS cascade ties:

| Priority | Layer | Notes |
|:--|:--|:--|
| `0` | Base (`docmd-main.css`, `docmd-main.js`) | Always loaded first |
| `10` | **Template default** (`@docmd/template-classic` uses `10`) | Default priority for `templateAssets` |
| `15` | User `theme.customCss` / `theme.customJs` | User overrides |
| `20` | Plugin assets (`getAssets()`) | Search, AI Assistant, OpenAPI, Threads, Playground, etc. |
| `25+` | Opinionated template (`@docmd/template-summer` uses `25`) | Loads after plugin CSS so the template can skin plugin widgets |
| `max + 1` | Template `paletteCss` | Loaded automatically only when a non-default palette or font is active |

**Hard CSS rules for template authors:**
1. **Never use `!important` in template CSS.** Users must be able to override your template styles cleanly without specificity wars.
2. **Bridge core CSS tokens.** Map your template's palette onto `--docmd-*`, `--bg-color`, `--sidebar-bg`, `--text-color`, etc. so plugins like `@docmd/plugin-ai`, `@docmd/plugin-openapi`, `@docmd/plugin-git`, and `@docmd/plugin-threads` inherit your theme automatically in both light and dark modes.

## Resolution Order (`config.template`) {#resolution-order}

1. **`frontmatter.template`**: Per-page override (`"summer"`, `"template-summer"`, and `"@docmd/template-summer"` all resolve identically).
2. **`config.templates[glob]`**: Per-section glob map in `docmd.config.json`.
3. **`config.template`**: Top-level site-wide template setting (e.g. `"classic"` or `"summer"`, auto-installed during pre-flight).
4. **Built-in `@docmd/ui` default (Template v2)**: Fallback if unconfigured or if a template file is missing on disk (emits at most one TUI warning per build).

## See Also {#see-also}

- [api-dev.md#template-resolver-api](./api-dev.md#template-resolver-api): `resolveTemplate` and `clearTemplateResolverCache`.
- [plugin-development.md](./plugin-development.md): `package.json#docmd` manifest and ESM export requirements.
- [security-and-regression-checklist.md](./security-and-regression-checklist.md): SPA script execution and highlight flash regression checks.
