---
title: Multi-Project Workspaces
description: Configuring and building multi-project documentation monorepos in root docmd.config.json with grouped or flat workspace.projects, shared template and logo inheritance, hidden showcase projects, and switcher options in docmd 0.11.1.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Multi-Project Workspaces (`docmd.config.json`)

## 1. Overview

For monorepos and multi-product documentation portals, `docmd` orchestrates multiple independent projects directly from a unified root **`docmd.config.json`** (or `.jsonc`, `.ts`, `.js`) via the `workspace.projects` block.

> **Retired file:** `docmd.workspace.js` is retired. Define multi-project portals inside root `docmd.config.json` under `workspace.projects`.

```text
acme-monorepo/
├── docmd.config.json              # Unified workspace root configuration
├── assets/                        # Shared assets inherited by all member projects
├── public/                        # Optional workspace-wide root static files
├── packages/
│   ├── main/
│   │   ├── docmd.config.json
│   │   └── docs/
│   ├── sdk/
│   │   ├── docmd.config.json
│   │   └── docs/
│   └── showcase-indigo/
│       ├── docmd.config.json
│       └── docs/
└── site/                          # Unified build output
    ├── index.html                 # Root project (prefix: "/")
    ├── sdk/                       # Subpath project (prefix: "/sdk")
    └── templates/indigo/          # Hidden showcase project
```

---

## 2. Root `docmd.config.json` Configuration

`workspace.projects` accepts three formats:

1. **Grouped object map (recommended):** `{ "Core": [...], "Libraries": [...] }`
2. **Grouped array blocks:** `[{ "group": "Core", "items": [...] }]`
3. **Flat array:** `[{ "prefix": "/", "src": "docs-main", "title": "Core" }]`

Exactly one project must mount at `prefix: "/"`.

```jsonc "docmd.config.json"
{
  "template": "default",
  "logo": {
    "light": "assets/images/logo-dark.png",
    "dark": "assets/images/logo-light.png",
    "alt": "Acme Docs",
    "href": "https://acme.example.com"
  },
  "workspace": {
    "switcher": {
      "enabled": true,
      "position": "sidebar-top",   // "sidebar-top" | "sidebar-bottom" | "options-menu" | "header"
      "showPath": false            // Default: false; set true to show URL prefix beside title
    },
    "projects": {
      "Core": [
        { "title": "Acme Platform", "prefix": "/", "src": "packages/main" },
        { "title": "TypeScript SDK", "prefix": "/sdk", "src": "packages/sdk", "tag": "NEW" }
      ],
      "Libraries": [
        { "title": "CLI Tools", "prefix": "/cli", "src": "packages/cli" }
      ],
      "Templates": [
        { "title": "Default", "prefix": "/templates/default", "src": "templates/default" },
        { "title": "Default: Indigo", "prefix": "/templates/default-indigo", "src": "templates/default-indigo", "hidden": true }
      ]
    }
  },
  "cloud": {
    "projectId": "docmd_example123",
    "assistant": true
  }
}
```

### Flat Array Example

```jsonc "docmd.config.json"
{
  "template": "default",
  "workspace": {
    "switcher": {
      "enabled": true,
      "position": "sidebar-top",
      "showPath": false
    },
    "projects": [
      { "title": "Core", "prefix": "/", "src": "packages/main" },
      { "title": "SDK", "prefix": "/sdk", "src": "packages/sdk" },
      { "title": "Cloud API", "prefix": "/cloud", "src": "packages/cloud" }
    ]
  }
}
```

---

## 3. Project Entry Options (`workspace.projects`)

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `prefix` | `string` | Required | URL mount path in the unified output. Exactly one project must use `"/"`. |
| `src` | `string` | Required | Relative folder containing the project's `docmd.config.json` and Markdown source. |
| `title` | `string` | Project `title` | Display label shown in the project switcher dropdown. |
| `icon` | `string` | - | Optional Lucide or Iconify icon next to the project name in the switcher. |
| `tag` / `badge` | `string \| { text, color }` | - | Optional status badge in the switcher (for example `"beta"`, `"NEW"`, or `{ "text": "v2", "color": "info" }`). |
| `hidden` | `boolean` | `false` | Build the project normally at its `prefix` without listing it in the switcher dropdown (unless currently active). Ideal for palette showcases, live demos, or unlisted microsites. |
| `group` | `string` | - | Optional group heading when using a flat project array. |

### Switcher Settings (`workspace.switcher`)

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | Render the cross-project switcher UI. |
| `position` | `'sidebar-top' \| 'sidebar-bottom' \| 'options-menu' \| 'header'` | `'sidebar-top'` | Placement of the switcher control. |
| `showPath` | `boolean` | `false` | Display each project's URL `prefix` beside its title in the dropdown. Defaults to `false` for cleaner switcher menus. |

---

## 4. Inheritance & Shared Workspace Defaults

Top-level keys in the root `docmd.config.json` act as global defaults inherited by every member project unless the member project overrides them explicitly:

- **Template & Logo Inheritance:** Root `template` (for example `"default"`, `"classic"`, `"summer"`) and `logo` (`light`, `dark`, `alt`, `href`, `height`) propagate cleanly to all member projects. Individual projects (such as template or palette showcases) can still override `template` or `theme.palette` locally.
- **Shared Assets:** Files placed in the workspace root `assets/` folder are shared across all projects; a member project's own `assets/` overrides matching paths locally.
- **Shared Banners, Cloud & Plugins:** Root `layout.banners`, `cookie`, `cloud`, and `plugins` apply across the portal unless overridden per project.

---

## 5. Build, Diagnostics & Programmatic API

1. **Unified Pre-Flight Dependency Resolution:** Before building member projects, `docmd` scans the root and every member config, then installs any missing optional plugins, templates, engines, or `docmd-search` peers in a single batch.
2. **Cross-Project Search & AI RAG:** Each member builds its own search index under its mount path while the workspace coordinates unified discovery and `@docmd/plugin-ai` / `docmd-assistant` context across projects.
3. **Workspace-Aware Diagnostics (`docmd doctor`):** Running `docmd doctor` at the workspace root inspects every member project's routes, config, assets, plugins, and `lite-audit` security checks in one consolidated report.
4. **Workspace-Aware OpenAPI Resolution:** `@docmd/plugin-openapi` resolves external spec paths relative to the member project directory first, falling back to the workspace root.
5. **Programmatic Workspace API:**

```javascript
import { detectWorkspace, isWorkspace, buildWorkspace } from '@docmd/core';

const wsConfig = await detectWorkspace('docmd.config.json');
if (wsConfig && isWorkspace(wsConfig)) {
  await buildWorkspace(wsConfig, { isDev: false });
}
```
