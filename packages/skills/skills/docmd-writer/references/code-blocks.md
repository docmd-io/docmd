---
title: Code Blocks
description: Formatting rules for fenced code blocks, file titles, language identifiers, v0.11 containers (code-group, diff, filetree, playground), variable interpolation, and inline code in docmd v0.11.1.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Code Blocks

`docmd` renders fenced code blocks with a language identifier and an optional **file title**. Both matter. Omitting the file title is the single most common formatting mistake in `docmd` prose and translations.

## Anatomy of a Code Block

A `docmd` code block looks like this:

````md
```javascript "docmd.config.js"
import { defineConfig } from '@docmd/core';

export default defineConfig({
  siteTitle: 'My Documentation',
});
```
````

- **Language identifier** (`javascript`, `js`, `json`): drives build-time syntax highlighting via `@docmd/lite-hl`. Always required.
- **File title** (`"docmd.config.js"`): the quoted string after the language identifier. Renders as a header bar above the code across official templates, complete with a copy button.

## The File-Title Rule

> Any code block whose example is clearly for a specific file MUST include the file name as a quoted title after the language identifier.

Apply the rule to **every** code block that shows the contents of a real file. Do not apply it to generic shell commands or language-agnostic snippets.

| Code block content | Add file title |
| --- | --- |
| `docmd.config.js` / `docmd.config.ts` / `docmd.config.json` | `"docmd.config.js"` (or matching extension) |
| `docmd.workspace.js` | `"docmd.workspace.js"` |
| `package.json` | `"package.json"` |
| `navigation.json` | `"navigation.json"` |
| `assets/i18n/<locale>.json` (e.g. `pt-BR.json`, `fr.json`) | the actual filename, e.g. `"assets/i18n/pt-BR.json"` |
| `public/robots.txt`, `public/CNAME` | `"public/robots.txt"`, `"public/CNAME"` |
| `.github/workflows/*.yml` | the workflow filename, e.g. `".github/workflows/deploy.yml"` |
| `Dockerfile` | `"Dockerfile"` |
| `nginx.conf` | `"nginx.conf"` |
| `Caddyfile` | `"Caddyfile"` |
| Generic shell commands | none |
| Generic code samples (no file context) | none |
| YAML frontmatter (page metadata is generic) | none |

When an English source omits a file title, translations across all 13 UI locales (`en`, `es`, `fr`, `de`, `ja`, `zh`, `zh-TW`, `hi`, `ko`, `ru`, `tr`, `ar`, `pt-BR`) must still add it. Translations inherit structure, not omissions.

## When to Use Which Language Identifier

The identifier drives highlighting and `docmd` compiler integrations (`mermaid`, `openapi`, `playground`). Use the most specific identifier that matches the block.

| Content | Identifier |
| --- | --- |
| `docmd.config.js`, JavaScript / TypeScript modules | `js` / `javascript` / `ts` / `typescript` (match the file extension) |
| `docmd.config.json`, `navigation.json`, `package.json` | `json` |
| YAML workflow files, OKF manifests (`okf.yaml`), K8s manifests | `yaml` |
| OpenAPI 3.0 / 3.1 interactive specification blocks | `openapi` (renders interactive UI via `@docmd/plugin-openapi`; use `yaml` or `json` only for raw source) |
| MDX examples containing JSX components (`<Callout>`, `<Tabs>`) | `mdx` |
| Markdown shown as an example | `md` or `markdown` |
| Dockerfile | `dockerfile` |
| Shell commands | `bash` or `sh` (pick one and stay consistent) |
| CSS | `css` |
| HTML | `html` |
| Mermaid diagrams | `mermaid` (or `::: mermaid` container when adding `title`, `zoom`, or `align`) |
| Plain output or logs | `text` or `plain` |
| Diff snippets | `diff` (or `::: diff` container for rich before/after upgrades) |

Prefer `::: filetree` over ASCII `text` trees whenever showing project or folder layouts.

## v0.11 Code Containers (`code-group`, `diff`, `filetree`)

Use the built-in v0.11 containers instead of hand-rolling markdown workarounds:

- **`::: code-group` / `::: /code-group`**: Group parallel snippets across package managers (`npm`, `pnpm`, `yarn`) or languages (`js`, `ts`, `json`) into synchronised tabs.
  ````md
  ::: code-group
  ```bash "pnpm"
  pnpm add -D @docmd/core
  ```
  ```bash "npm"
  npm install -D @docmd/core
  ```
  ::: /code-group
  ````
- **`::: diff` / `::: /diff`**: Highlight upgrade or migration changes clearly with added and removed lines instead of asking readers to compare two separate full-file blocks.
- **`::: filetree` / `::: /filetree`**: Present directory structures cleanly with collapsible folders and highlighted files.

Always pair container openings with explicit closers (`::: /code-group`, `::: /diff`, `::: /filetree`).

## Runnable, Illustrative, or Interactive Playground

Code blocks in `docmd 0.11.1` fall into three categories. Make it clear to the reader which one they are looking at:

1. **Runnable file block**: the reader can paste this into a file and it will work. Use complete files. No `...`, no `// rest of file`. Always apply the file-title rule.
2. **Illustrative snippet**: the block highlights a single key or pattern. Use comments (`// ...existing config...`) to mark omitted lines explicitly.
3. **Interactive Playground (`::: playground` or ```` ```js playground ````)**: the reader can execute and edit JavaScript or HTML/CSS/JS live in the browser via `@docmd/plugin-playground`. Prefer `::: playground src="./examples/demo.js" title:"..." /:::` when keeping runnable example files tested on disk.

For runnable blocks, prefer showing a **complete file** rather than a fragment. Complete files prevent three common failures:

- The reader's mental model of what else belongs in the file is wrong.
- Translations lose context that the English source compressed.
- The reader has to guess at imports (`import { defineConfig } from '@docmd/core'`), indentation, and closing braces.

If the file is genuinely too long, link to a real example in the repository rather than truncating it.

## Variables Inside Code Blocks (`{{ ... }}` vs `\{{ ... }}`)

`docmd 0.11.1` interpolates `{{ variable }}` tokens inside fenced code blocks and inline code spans, and its Copy button copies live hydrated `{{ user.* }}` values:

- **Personalised reader examples**: Use reactive user variables with sensible fallbacks so readers see their own credentials or endpoints automatically:
  ````md
  ```bash
  curl -H "Authorization: Bearer {{ user.apiKey || 'YOUR_API_KEY' }}" https://api.example.com/v1/projects
  ```
  ````
- **Literal template syntax (Mustache, Handlebars, Vue, GitHub Actions `${{ }}`, or teaching `docmd` variables)**: Escape the opening braces with a leading backslash (`\{{ var }}`) whenever you want the reader to see literal `{{ var }}` without `docmd` evaluating it at build time. Standard GitHub Actions `${{ secrets.TOKEN }}` is preserved automatically when undefined, or escape as `$\{{ secrets.TOKEN }}` if a collision exists.

## Captions and Surrounding Prose

A code block needs one sentence before it that says what the reader is looking at. The sentence should make sense on its own because it acts as the alt text of the block.

**Good:**

> The minimal `docmd.config.js` for a single-language site looks like this:

**Bad:**

> Here is the config:

Add one sentence after the block stating what happens next: run it, replace a placeholder, or save the file. Do not leave the block hanging.

## Inline Code

Use inline code (single backticks) for:

- File and directory names: `docmd.config.js`, `package.json`, `public/robots.txt`, `site/okf/okf.yaml`.
- CLI commands: `npx @docmd/core dev`, `docmd serve`, `docmd doctor`, `docmd mcp`, `docmd skills install`.
- Config keys: `template`, `theme.appearance`, `plugins.okf`, `serve.actions.enabled`, `variables.dynamic`.
- Function and type names: `defineConfig`, `definePlugin`, `defineTemplate`, `createActionDispatcher`, `resolveEngine`.
- Environment variables: `DOCMD_VAR_API_URL`, `DOCMD_NO_OPEN`, `DOCMD_STRICT`.
- Placeholders the reader will replace: `<your-repo>`, `<locale>`.

Do not use inline code for prose emphasis. If the word is not a literal the reader will type, inspect, or paste, omit the backticks.

## Omissions Inside Illustrative Code

Use `// ...existing code...` (or the language's comment syntax) to mark omitted lines inside an illustrative block:

````md
```js "scripts/release.js"
// ...existing code...
const version = await bumpVersion('patch');
await publish(version);
// ...existing code...
```
````

Do not use `...` alone: it reads as spread syntax in JavaScript and confuses the syntax highlighter.

## Quick Checklist

Before committing a page, verify every code block:

- [ ] Language identifier is present and specific (`js`, `ts`, `json`, `yaml`, `bash`, `mdx`, `openapi`, `mermaid`, `diff`, `text`).
- [ ] Every block showing a real file includes its quoted file title.
- [ ] Multi-tool or migration examples use `::: code-group`, `::: diff`, or `::: filetree` where appropriate.
- [ ] Runnable blocks are complete (including `defineConfig` / `definePlugin` imports where applicable).
- [ ] Literal `{{ ... }}` syntax meant to be shown verbatim is escaped as `\{{ ... }}`.
- [ ] One sentence before the block names what it is; one sentence after tells the reader what to do next.
- [ ] Inline code is used only for literals, never for prose emphasis.
- [ ] No bare `...` inside illustrative blocks: use a comment marker.
