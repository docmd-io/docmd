---
title: Plugin Development
description: Guide to authoring custom docmd plugins with definePlugin, package.json#docmd manifest, ESM exports, 16 capabilities (including route-graph and workspace-post-build), declarative phase ordering, triggers, onDoctorCheck, and production serve actions.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Plugin Development

Full docs:
- Building Plugins: https://docs.docmd.io/development/building-plugins
- Plugin Examples: https://docs.docmd.io/development/plugin-examples
- Plugin Usage: https://docs.docmd.io/plugins/usage

## 1. Plugin Descriptor & `definePlugin` {#plugin-structure}

Every plugin must export a `plugin` descriptor. Use `definePlugin` from `@docmd/api` for full TypeScript IntelliSense across descriptor metadata and hooks:

```typescript "src/index.ts"
import { definePlugin } from '@docmd/api';

export default definePlugin({
  plugin: {
    name: 'my-plugin',                                // Unique identifier
    version: '1.0.0',                                 // Optional semver (defaults to package.json version)
    capabilities: ['head', 'route-graph', 'post-build', 'doctor'],
    phase: 'generate',                                // 'index' | 'generate' | 'publish' | 'finalize'
    requiresLiveServer: false,                        // true if client assets need dev/serve RPC
    triggers: { pageHtmlMatches: 'data-my-widget' },  // Optional default AssetCondition for getAssets()
  },
  // ... hooks
});
```

Naming conventions:
- Official plugins live in `packages/plugins/<name>/` and publish as `@docmd/plugin-<name>` (configured via shorthand `"<name>"`).
- Community plugins should prefix with `docmd-plugin-` and are configured in `docmd.config.json` by their **full npm package name** (there is no alias system for third-party plugins, preventing supply-chain confusion).

## 2. The `package.json#docmd` Manifest Namespace & ESM Exports {#manifest-namespace}

Every official plugin, template, and engine in the monorepo **must** declare a `docmd` block in its `package.json`. The build-time registry generator reads this block and cross-checks that `docmd.capabilities` matches the runtime `PluginDescriptor.capabilities`.

```json "package.json"
{
  "name": "@docmd/plugin-foo",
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
  "docmd": {
    "key": "foo",
    "kind": "plugin",
    "displayName": "Foo",
    "tagline": "One-line summary shown in catalogues and docmd doctor",
    "capabilities": ["head", "build", "post-build", "doctor"],
    "requiresLiveServer": false
  }
}
```

- **ESM `exports["."].default` is mandatory**: Always include `"default": "./dist/index.js"` alongside `"import"`. Without `"default"`, Node's CJS resolver throws `ERR_PACKAGE_PATH_NOT_EXPORTED` on the auto-installer's first resolution pass.
- **`requiresLiveServer: true`**: Use this for interactive plugins that rely on the WebSocket RPC bridge (such as `@docmd/plugin-threads`). During static `docmd build`, docmd automatically omits the plugin's client assets (`getAssets`, `generateScripts`, `generateMetaTags`) while keeping `markdownSetup` active so containers still parse cleanly. Under `docmd dev` (and `docmd serve` with `serve.actions.enabled: true`), client assets are included. Users can override per-site with `devOnly: false` or `liveOnly: false`.

## 3. Capabilities to Hooks (16 Capabilities) {#capabilities}

Capabilities are a **strict allowlist**. Implementing a hook without declaring its capability in `plugin.capabilities` causes the hook to be ignored and triggers a build-time registry warning in the monorepo.

| Capability | Allowed Hooks | Purpose |
|:--|:--|:--|
| `init` | `onConfigResolved` | Read or modify normalised config right after load |
| `markdown` | `markdownSetup` | Extend the `markdown-it` parser (synchronous only) |
| `head` | `generateMetaTags`, `generateScripts` (head) | Inject tags or scripts into `<head>` |
| `body` | `generateScripts` (body) | Inject scripts before `</body>` |
| `build` | `onBeforeParse`, `onAfterParse`, `onBeforeBuild`, `onBeforeRender`, `onPageReady` | Transform content and page metadata during compilation |
| `route-graph` | `onRouteGraph` | Inspect the canonical `RouteGraph` once page compilation completes |
| `post-build` | `onPostBuild` | Run after all HTML and `resolvedAssets` are ready (ordered by `phase`) |
| `workspace-post-build` | `onWorkspacePostBuild` | Run once after all projects in a workspace finish building |
| `dev` | `onDevServerReady` | Access raw Node HTTP server and `wss` (`docmd dev` only) |
| `server` | `onServerReady` | Receive `ServerHandle` in both `docmd dev` and `docmd serve` |
| `assets` | `getAssets` | Copy local files or inject `<link>`/`<script>` with optional `condition` |
| `actions` | `actions` | Interactive WebSocket RPC handlers (`dev` + `serve` with `serve.actions`) |
| `events` | `events` | Fire-and-forget event handlers (`dev` + `serve` with `serve.actions`) |
| `translations` | `translations` | Return locale UI strings map |
| `template` | `templates`, `templateAssets` | Exclusive to template packages (cannot combine with other capabilities) |
| `doctor` | `onDoctorCheck` | Register custom health checks executed by `docmd doctor` |

## 4. Declarative `phase` Ordering {#declarative-phase}

Post-build plugins declare an optional `plugin.phase` so execution order is deterministic without hardcoding plugin names in core:

| Phase | Order | Typical Use |
|:--|:--|:--|
| `'index'` | 1st | Search indexers, semantic chunking, knowledge graph builders |
| `'generate'` | 2nd | Sitemaps, RSS/Atom feeds, `llms.txt`, OKF bundles, OpenAPI specs |
| `'publish'` | 3rd (default) | General post-build emitters and asset transformers |
| `'finalize'` | 4th | Integrity checks, manifest signing, final reporting |

If `phase` is omitted, docmd defaults to `'publish'`.

## 5. Hook Signatures {#hook-signatures}

### Init & Setup {#init-setup}

```typescript
// capability: 'init'
onConfigResolved: async (config) => {
  config.title = config.title || 'My Docs';
},

// capability: 'markdown' (synchronous only)
markdownSetup: (md, pluginOptions) => {
  md.use(myMarkdownItPlugin, pluginOptions);
},
```

### Build Phase (`capability: 'build'`) {#build-phase}

```typescript
// Modify raw markdown string before parsing
onBeforeParse: async (src, frontmatter, filePath) => {
  return src;
},

// Modify rendered markdown HTML body before template wrapping
onAfterParse: async (html, frontmatter, filePath) => {
  return html;
},

// Heavy pre-computation or indexing across all parsed pages before HTML rendering
onBeforeBuild: async ({ config, pages, tui, options, engine, cacheDir, projectStore, runWorkerTask }) => {
  tui.step('Indexing content', 'WAIT');
  // ... process pages using sandboxed `engine` or `cacheDir` ...
  tui.step('Indexing content', 'DONE');
},

// Mutate page.frontmatter or page.html in-place before EJS template runs
onBeforeRender: async (page) => {
  page.frontmatter.wordCount = page.html.split(/\s+/).length;
},

// Inspect fully assembled page object right before disk write
onPageReady: async (page) => {
  // page.outputPath, page.urls, etc.
},
```

### Route Graph (`capability: 'route-graph'`) {#route-graph}

Use `onRouteGraph` when your plugin needs a normalised view of every built route, heading tree, locale, and version without scraping HTML:

```typescript
// capability: 'route-graph'
onRouteGraph: async (graph, ctx) => {
  const home = graph.byPathname.get('/');
  ctx.log(`Indexed ${graph.nodes.length} routes (home: ${home?.title ?? 'none'})`, 'DONE');
},
```

### Post-Build & Workspace Post-Build (`post-build`, `workspace-post-build`) {#post-build}

`onPostBuild` receives a deeply frozen `resolvedAssets` array (`readonly ResolvedAsset[]`), an optional sandboxed `engine`, an isolated `cacheDir` under `.docmd/cache/plugins/<name>`, and `projectStore`:

```typescript
// capability: 'post-build'
onPostBuild: async ({ config, pages, outputDir, resolvedAssets, tui, log, engine, cacheDir, projectStore }) => {
  log(`Verified ${pages.length} pages and ${resolvedAssets.length} declared assets.`, 'DONE');
},

// capability: 'workspace-post-build'
onWorkspacePostBuild: async ({ workspaceRoot, outputDir, config, projects, log }) => {
  log(`Aggregated ${projects.length} workspace projects into ${outputDir}.`, 'DONE');
},
```

### Head, Body & Conditional Assets (`head`, `body`, `assets`) {#assets-and-injection}

Prefer `getAssets()` with `condition` (or descriptor-level `plugin.triggers`) so pages that do not use your plugin's syntax pay **0 KB** of CSS/JS overhead. When `plugin.triggers` is set and zero pages match, docmd also skips copying the plugin's file assets:

```typescript
// capability: 'assets'
getAssets: (pluginOptions) => [
  {
    path: path.join(__dirname, 'assets/my-plugin.css'),
    url: 'assets/css/my-plugin.css',
    type: 'css',
    position: 'head',
    priority: 20,
    condition: {
      pageHtmlMatches: ['class="my-widget"', 'data-my-widget'],
      // or frontmatterHas: 'myPlugin'
    },
  },
  {
    path: path.join(__dirname, 'assets/my-plugin.js'),
    url: 'assets/js/my-plugin.js',
    type: 'js',
    position: 'body',
    priority: 20,
    attributes: { defer: true },
    condition: { pageHtmlMatches: 'class="my-widget"' },
  },
],
```

For per-page dynamic tags or inline config scripts:

```typescript
// capability: 'head'
generateMetaTags: async (config, page, relativePathToRoot) => {
  return `<meta name="x-page-slug" content="${page.urls?.slug || ''}">`;
},

// capability: 'head' and/or 'body'
generateScripts: (config, options) => ({
  headScriptsHtml: '',
  bodyScriptsHtml: '<script>window.__MY_PLUGIN__ = true;</script>',
}),
```

### Server Lifecycle & Production Actions (`server`, `actions`, `events`) {#server-and-actions}

Plugin actions run in both `docmd dev` and `docmd serve` (when `serve.actions.enabled: true`):

```typescript
// capability: 'server'
onServerReady: async (handle) => {
  const timer = setInterval(() => handle.rebuild(), 60_000);
  handle.onShutdown(() => clearInterval(timer));
},

// capability: 'actions'
actions: {
  'my-plugin:save-note': async (payload, ctx) => {
    // Under `serve`, ctx.caller.identity holds the value of `serve.actions.identityHeader`.
    // In `dev`, ctx.caller.identity is always null.
    const author = ctx.caller.identity || (ctx.mode === 'dev' ? 'local' : null);
    if (!author) throw new Error('Authentication required to save notes');

    const content = await ctx.readFile(payload.file);
    await ctx.writeFile(payload.file, `${content}\n\n> Note by ${author}: ${payload.note}`);
    return { saved: true };
  },
},

// capability: 'events'
events: {
  'my-plugin:viewed': (data, ctx) => {
    // Fire-and-forget handler
  },
},
```

> **Security contract under `docmd serve`:** `ctx.writeFile` and `ctx.source` automatically reject writes when `ctx.caller.identity` is `null`. Never bypass `ctx.writeFile` with raw `fs.writeFile` on untrusted paths or unauthenticated callers.

### Doctor Diagnostics (`capability: 'doctor'`) {#doctor-check}

Plugins can register custom pre-flight checks executed by `npx @docmd/core doctor` (including `--json` and `--strict` runs):

```typescript
// capability: 'doctor'
onDoctorCheck: async ({ projectRoot, config, pluginOptions, mode }) => {
  if (!pluginOptions?.apiKey && !process.env.MY_PLUGIN_KEY) {
    return [{
      name: 'my-plugin: credentials',
      status: 'warn', // 'ok' | 'warn' | 'error'
      message: 'No API key configured for my-plugin',
      hint: 'Set MY_PLUGIN_KEY in your environment or plugins["my-plugin"].apiKey in docmd.config.json',
      fixable: false,
    }];
  }
  return [{
    name: 'my-plugin: credentials',
    status: 'ok',
    message: 'API key configured',
  }];
},
```

### Scoping on `noStyle` Pages {#nostyle-scope}

Plugins run on `noStyle: true` (and `layout: blank`) pages by default. Export `noStyle: false` on your plugin module if its scripts and styles should be skipped unless explicitly opted in via page frontmatter (`plugins: { myPlugin: true }`).

## See Also {#see-also}

- [api-dev.md](./api-dev.md): `@docmd/api` vs `@docmd/runtime`, `RouteGraph`, `WorkspacePostBuildContext`, `ProjectStore`, and RPC tools.
- [template-development.md](./template-development.md): `defineTemplate` and `capabilities: ['template']`.
- [engines.md](./engines.md): offloading work via `engine` and `runWorkerTask`.
- [security-and-regression-checklist.md](./security-and-regression-checklist.md): plugin output-injection and security rules.
