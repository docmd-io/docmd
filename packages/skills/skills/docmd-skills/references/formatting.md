---
title: Formatting & Containers
description: Full syntax reference for frontmatter layouts, v0.11 containers (code-group, diff, filetree, param/field/response-field, accordion/accordion-group, colors/color, tile, blogs, self-closing icon, openapi, playground, mermaid, tip/tooltip), and MDX components in docmd 0.11.1.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Formatting & Containers

## 1. Frontmatter & Page Layouts (`layout:`)

Every `.md` or `.mdx` file should start with YAML frontmatter enclosed in `---`. If frontmatter is omitted, `docmd` falls back to the first `# H1` as the page title.

### Built-in `layout:` Values

| Layout | Description |
| :--- | :--- |
| `doc` | Default documentation layout with left navigation sidebar, main content column, and right-hand TOC rail. |
| `reference` | Two-column API reference shell optimised for `::: openapi`, `::: param`, and code examples. |
| `article` | Three-column editorial blog post layout with recent-posts rail, reading metadata, share rail, and automatic `/blog/feed.xml` RSS inclusion. |
| `landing` | Full-width marketing or product landing page without sidebar chrome (pair with `::: hero`, `::: card`, `::: tile`). |
| `blank` | Minimal bare canvas without documentation chrome for custom pages or embeds. |

```yaml
---
title: Page Title                   # Required (falls back to first H1 if omitted)
description: Meta description       # Recommended: SEO, link cards, OKF concepts, and search snippets
permalink: /custom-url/             # Override file-based URL routing
layout: doc                         # 'doc' | 'reference' | 'article' | 'landing' | 'blank'
template: summer                    # Optional per-page template override
toc: false                          # Disable the right-hand "On This Page" table of contents
noindex: true                       # Exclude from search index, sitemap.xml, and llms.txt
llms: false                         # Exclude from llms.txt & llms-full.txt only
okf: false                          # Exclude from OKF bundle (or pass { type: 'guide' })
type: guide                         # Semantic classification ('concept' | 'guide' | 'reference' | 'api' | 'runbook')
tags:
  - configuration
  - containers
author: Jane Doe                    # Attribution metadata (and article byline)
authorRole: Staff Engineer          # Optional article author role
date: 2026-12-27                    # Publication date (used for blog sorting & RSS)
cover: /assets/images/cover.png     # Optional article cover image
featured: true                      # Highlight in ::: blogs listings
version: "0.11.1"                   # Content version tag
titleAppend: false                  # Suppress automatic "- Site Title" suffix on <title>
editUrl: false                      # Disable the "Edit this page" footer link
banner: null                        # Suppress global announcement banners on this page
ldJson:                             # Inject custom Schema.org JSON-LD structured data
  "@context": "https://schema.org"
  "@type": "TechArticle"
  headline: "Formatting & Containers"
seo:
  canonicalUrl: https://docs.example.com/content/formatting
components:
  sidebar: false
  footer: false
---
```

> **Note:** Frontmatter strings (`title`, `description`, etc.) are automatically exposed to the [Variables & Personalisation Engine](./variables.md) as `{{ page.title }}`, `{{ page.description }}`, `{{ page.slug }}`, and `{{ page.path }}`.

---

## 2. Container Syntax Rules

`docmd` custom containers use `:::` fences and follow four core authoring rules:

1. **Explicit Closing Tags (`::: /type`):** Always close nested containers with explicit typed closers (`::: /callout`, `::: /tabs`, `::: /tab`, `::: /card`, `::: /grids`, `::: /steps`, `::: /accordion-group`, `::: /accordion`, `::: /diff`, `::: /mermaid`, `::: /playground`, `::: /tip`) to prevent nesting ambiguity.
2. **Self-Closing Leaf / Inline Directives (`/:::`):** Single-line or inline containers such as `::: icon`, `::: blogs`, `::: openapi`, `::: playground src="..."`, and `::: color` terminate cleanly with `/:::`:
   ```markdown
   ::: icon zap color:warning /::: **Fast incremental builds**
   ::: blogs view:"grid" limit:6 /:::
   ```
3. **Universal Key-Value Attributes:** Headers accept `key:value` or `key:"quoted value"` arguments alongside positional titles:
   ```markdown
   ::: callout warning title:"Database Migration Required" icon:alert-triangle
   Run the migration script before restarting the worker pool.
   ::: /callout
   ```
4. **Trailing Comments (`# comment`):** Any opening or closing fence may end with `# comment` (with a leading space), stripped at compile time.

---

## 3. Core Content Containers

### Callouts (`::: callout`)

Types: `info`, `note`, `tip`, `warning`, `danger`, `success`.

```markdown
::: callout tip "Pro Tip"
Use `docmd dev` for live reload while editing documentation.
::: /callout

::: callout danger title:"Breaking Change" icon:shield-alert
Update legacy `docmd.workspace.js` files into root `docmd.config.json`.
::: /callout
```

### Cards, Tiles & Grids (`::: card`, `::: tile`, `::: grids`)

Adjacent `::: card` blocks wrap automatically in a responsive grid:

```markdown
::: card "Quick Start" icon:zap url:"/getting-started/"
Get up and running in under 2 minutes.
::: /card
```

Use `::: tile` (alias `::: preview-tile`) for visual showcase tiles (such as template or palette previews, feature showcases, or interactive cards):

```markdown
::: tile title:"Summer Template" url:"/templates/summer/" tag:"NEW"
Warm editorial documentation theme with terracotta, lagoon, and marigold palettes.
::: /tile
```

Use `::: grids [cols]` with `::: column` for arbitrary multi-column Markdown layouts:

```markdown
::: grids 2
::: column
Left column content.
::: /column
::: column
Right column content.
::: /column
::: /grids
```

### Tabs (`::: tabs`)

Supports shorthand `== Tab Name [icon]` or explicit `::: tab "Title" icon:...` sub-containers (recommended when nesting code fences or containers):

```markdown
::: tabs
::: tab "npm" icon:package
```bash
npm install -D @docmd/core
```
::: /tab

::: tab "pnpm" icon:zap
```bash
pnpm add -D @docmd/core
```
::: /tab
::: /tabs
```

### Code Groups (`::: code-group`)

Group multiple fenced code blocks into a sleek tabbed code switcher without writing `::: tab` wrappers. Tab labels are inferred from `[label]`, `title="..."`, or the language name:

````markdown
::: code-group
```ts [docmd.config.ts]
import { defineConfig } from '@docmd/core';
export default defineConfig({ title: 'Acme Docs' });
```
```json [docmd.config.json]
{
  "title": "Acme Docs"
}
```
::: /code-group
````

### Diff Viewer (`::: diff`)

Render syntax-highlighted before/after code diffs from two inline fenced code blocks (or file paths, with built-in protection against sensitive files such as `.env` or private keys):

````markdown
::: diff title:"Upgrade Config to v0.11"
```json [Before]
{ "siteTitle": "Acme", "theme": { "template": "summer" } }
```
```json [After]
{ "title": "Acme", "template": "summer", "theme": { "palette": "terracotta" } }
```
::: /diff
````

### File Tree (`::: filetree`)

Render clean repository directory trees with inline `#` comments, bold `**highlighted**` files, and `...` ellipses:

```markdown
::: filetree title:"Project Structure"
- **docmd.config.json** # Unified site or workspace config
- docs/
  - index.md # Landing page
  - guides/
    - quick-start.md
- public/ # Copied verbatim to site root
  - robots.txt
- ...
::: /filetree
```

### API Parameters & Fields (`::: param`, `::: field`, `::: response-field`)

Document API request parameters, config fields, and response properties with typed badges, defaults, and required/deprecated states:

```markdown
::: param name:"projectId" type:"string" required:true
Your unique docmd Cloud project identifier.
::: /param

::: field name:"thinking" type:"boolean | string" default:"false"
Controls reasoning effort (`"none"`, `"minimal"`, `"low"`, `"medium"`, `"high"`).
::: /field

::: response-field name:"status" type:"string"
Returns `"ok"` when the server is ready to accept traffic.
::: /response-field
```

### Accordions & Accordion Groups (`::: accordion`, `::: accordion-group`)

Aliases: `accordion`, `collapsible`, `details`. Group stacked items inside `::: accordion-group` (add `exclusive` so only one panel stays open at a time):

```markdown
::: accordion-group exclusive
::: accordion open "How does incremental caching work?"
Parsed pages are cached in `.docmd/cache/build` and invalidated automatically on change.
::: /accordion

::: accordion "How do I force a clean rebuild?"
Run `npx @docmd/core build --no-cache`.
::: /accordion
::: /accordion-group
```

### Colour Swatches (`::: colors`, `::: color`)

Showcase design tokens and brand palettes using a swatch grid (`::: colors` / `::: swatches`) or individual `::: color` directives:

```markdown
::: colors
::: color "#2563eb" name:"Primary Blue" /:::
::: color "#10b981" name:"Emerald Accent" /:::
::: color "#0f172a" name:"Slate Surface" /:::
::: /colors
```

### Blog Listings (`::: blogs`)

Embed a dynamic listing of `layout: article` posts on any page using a self-closing directive:

```markdown
::: blogs view:"grid" limit:6 /:::
::: blogs view:"list" tag:"release" limit:10 /:::
```

### Steps, Hero, Buttons, Tags, Embeds & Changelog

- **Steps (`::: steps` / `::: step`):** Numbered vertical stepper supporting `::: step "Title"` sub-containers or standard numbered lists.
- **Hero (`::: hero`):** Full-width landing hero paired with `::: button "Label" /path/ color:#2563eb`.
- **Inline Tags (`::: tag`):** Compact status pills (for example `::: tag "v0.11" color:info /:::`).
- **Embeds (`::: embed`):** Embed external media or local snippets safely (governed by `security.allowedIframeHosts`).
- **Changelog (`::: changelog` / `::: log`):** Timeline entries (`::: log version:"v0.11.1" date:"2026-12-27"` ... `::: /log`).

---

## 4. Inline Icons (`::: icon` & `icon:` Attribute)

Use **Lucide** icons everywhere by name, or **200,000+ Iconify icons** (`iconify:<set>:<name>`) when `@docmd/plugin-iconify` is enabled:

```markdown
<!-- Self-closing inline icon directive -->
::: icon zap color:warning /::: **Zero-config fast builds**
::: icon iconify:solar:sparkles-bold-duotone size:18px /::: **AI-ready documentation**

<!-- Container header icon attribute -->
::: card "GitHub Actions" icon:iconify:simple-icons:githubactions url:"/deployment/"
Automated CI/CD deployment workflows.
::: /card
```

All Iconify icons resolve at build time into inline `<svg>` nodes with zero runtime CDN requests.

---

## 5. OpenAPI Blocks (`::: openapi` & ```` ```openapi ````)

Render full OpenAPI 3.0 / 3.1 specifications or filter down to a single endpoint, complete with the interactive **Mock / Live API Console**:

```markdown
<!-- Full spec file -->
::: openapi ./specs/payments-v2.yaml /:::

<!-- Single endpoint filter -->
::: openapi ./specs/payments-v2.yaml POST /v1/charges /:::
```

Standard ```` ```openapi ```` code fences also remain supported for inline YAML/JSON specs or file paths.

---

## 6. Interactive Playgrounds (`::: playground`)

Powered by the built-in `@docmd/plugin-playground` plugin (0 KB client JS on pages without playgrounds). Executes JavaScript in an isolated Web Worker or renders HTML/CSS/JS inside a sandboxed iframe:

````markdown
```js playground title="Array Pipeline"
const scores = [82, 95, 68, 91, 100];
console.log('Top scores:', scores.filter(s => s >= 90));
```
````

Multi-block HTML + CSS + JS container or external file reference:

````markdown
::: playground title:"Interactive Counter" layout:"split" view:"live" tab:"preview"
```html
<button id="btn">Clicked 0 times</button>
```
```js
let count = 0;
const btn = document.getElementById('btn');
btn.addEventListener('click', () => {
  count++;
  btn.textContent = `Clicked ${count} times`;
});
```
::: /playground

::: playground src="./examples/fetch-users.js" title:"Fetch Users Example" /:::
````

| Attribute | Values | Default | Description |
| :--- | :--- | :--- | :--- |
| `title` | `"..."` | Language badge | Header bar title. |
| `src` / `file` | `"./path.js"` | - | Load code from disk at build time. |
| `icon` | `<icon-name>` | - | Header icon. |
| `lang` | `js` \| `html` \| `css` | Auto-detected | Override syntax language. |
| `live` | flag / `true` | `false` (JS), `true` (HTML) | Auto-run on page load. |
| `view` | `"code"` \| `"live"` | `"code"` (JS), `"live"` (HTML) | Initial active mode. |
| `tab` | `"preview"` \| `"console"` | `"preview"` (HTML), `"console"` (JS) | Initial output tab. |
| `layout` | `"stacked"` \| `"split"` | `"stacked"` | Editor and output arrangement. |
| `nocode` | flag / `true` | `false` | Hide editor and show output only. |
| `readonly` | flag / `true` | `false` | Disable live editing in the browser. |

---

## 7. Mermaid Diagrams (`::: mermaid` & ```` ```mermaid ````)

Bundled offline via `@docmd/plugin-mermaid` with zero external CDN requests:

```markdown
::: mermaid title:"Request Lifecycle" icon:git-branch align:center zoom:true theme:neutral
graph LR
  Client -->|HTTPS| Serve[docmd serve]
  Serve -->|Static HTML| Cache[Gzip Cache]
  Serve -->|POST /mcp| MCP[MCP Handler]
::: /mermaid
```

Attributes: `title`, `icon`, `align` (`left` | `center` | `right`), `zoom` (`true` | `false`), and `theme` (`default` | `dark` | `forest` | `neutral` | `base`).

---

## 8. Hover Tooltips (`::: tip` / `::: tooltip`)

Render accessible inline or block hover tooltips with optional links:

```markdown
<!-- Inline tooltip -->
The build emits an ::: tip "Open Knowledge Framework: structured machine-readable bundle" term:"OKF" url:"/plugins/okf/" /::: directory alongside static HTML.

<!-- Block tooltip wrapper -->
::: tooltip "Requires Node.js >= 20 and @docmd/core 0.11.1" title:"Compatibility Note"
Hover over this block to see version constraints.
::: /tooltip
```

---

## 9. MDX Components (`.mdx` & `.md`)

Powered by `@docmd/plugin-mdx` (`@docmd/lite-mdx`), JSX components compile at build time in both `.mdx` and `.md` files with zero React runtime shipped to the browser:

| Built-in MDX Component | Props | Equivalent Container |
| :--- | :--- | :--- |
| `<Callout>` | `type="info\|tip\|warning\|danger\|note\|success"`, `title` | `::: callout` |
| `<Cards>` | `cols={2\|3\|4}` | `::: grids` |
| `<Card>` | `title`, `icon`, `href` / `url` | `::: card` |
| `<Tabs>` | - | `::: tabs` |
| `<Tab>` / `<Tabs.Tab>` | `label` / `title`, `icon` | `::: tab` / `==` |
| `<Steps>` | - | `::: steps` |

---

## 10. Images, Code Highlighting & Smart Copy

```markdown
![Architecture Diagram](../assets/arch.png){.border .shadow width="600px" align="center" caption="System Architecture"}
```

- Relative asset links such as `../assets/arch.png` are resolved safely by `@docmd/parser` across subpath, workspace, and offline builds.
- Standard fenced code blocks are highlighted at build time via `@docmd/lite-hl` and include a copy button.
- **Smart Copy-Code Variable Hydration:** Clicking **Copy** on a code block containing reactive `{{ user.* }}` tokens copies the reader's live hydrated value rather than the raw template syntax.
