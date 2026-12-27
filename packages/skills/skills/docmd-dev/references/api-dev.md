---
title: API Reference (Framework & Plugin Author)
description: Plugin-author and framework internals covering the @docmd/api vs @docmd/runtime split, URL utilities, RouteGraph, WorkspacePostBuildContext, ProjectStore, RPC action dispatcher, template resolver, engine loader, window.docmd runtime SDK, and @docmd/skills MCP helpers.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# API Reference (Framework & Plugin Author)

Use this reference when writing a **docmd plugin, custom template, build engine, or core contribution**.

For the user-facing programmatic build API (`build`, `dev`, `serve`, `buildLive`, `buildWorkspace`), load **api-user.md** in the **docmd-skills** skill.

## Package Split: `@docmd/api` vs `@docmd/runtime` {#package-split}

Since v0.11, framework authoring APIs are split cleanly into two packages:

- **`@docmd/api`**: Lean public SDK with zero heavy runtime dependencies. Exports `defineConfig`, `definePlugin`, `defineTemplate`, `safePath`, `asUserPath`, `TUI`, `createLogger`, centralised URL helpers, and all TypeScript contracts (`DocmdConfig`, `PluginDescriptor`, `PluginHooks`, `RouteGraph`, `WorkspacePostBuildContext`, `Engine`, `DoctorContext`). Third-party plugins and templates should depend only on `@docmd/api`.
- **`@docmd/runtime`**: Execution runtime used by `@docmd/core`, hosts, and advanced tooling. Exports the plugin loader and hook registry (`loadPlugins`, `createHookRegistry`, `hooks`, `runPluginDoctorChecks`), `.docmd/` state (`ProjectStore`), runtime dependency bootstrapper (`preflightEnsureRuntimeDeps`), WebSocket RPC dispatcher (`createActionDispatcher`), source editing tools (`createSourceTools`), and the engine loader and task helpers (`loadEngine`, `resolveEngine`, `createScopedEngine`, `discoverFiles`, `shutdownEngines`).

## Authoring Helpers (`@docmd/api`) {#authoring-helpers}

```typescript
import { defineConfig, definePlugin, defineTemplate } from '@docmd/api';

// Type-safe plugin definition
export default definePlugin({
  plugin: {
    name: 'my-plugin',
    version: '1.0.0',
    capabilities: ['route-graph', 'post-build'],
    phase: 'generate',
  },
  async onRouteGraph(graph, ctx) {
    // Inspect canonical page graph
  },
});
```

`defineConfig`, `definePlugin`, and `defineTemplate` are also re-exported from `@docmd/core` for convenience.

## URL & Path Utilities (`@docmd/api`) {#url-utilities}

Centralised URL and path helpers re-exported from `@docmd/parser` and `@docmd/utils`. Plugins **must** use these instead of custom string concatenation.

```typescript
import {
  sanitizeUrl,
  outputPathToSlug,
  outputPathToPathname,
  outputPathToCanonical,
  buildContextualUrl,
  buildRootRelativeUrl,
  buildAbsoluteContextualUrl,
  stripDefaultLocalePrefixFromHtml,
  rewriteHtmlLinks,
  createUrlContext,
  computePageUrls,
  buildAbsoluteUrl,
  resolveHref,
  normalizeInternalHref,
  safePath,
  asUserPath,
} from '@docmd/api';

// Convert output path to clean directory-style slug
outputPathToSlug('guide/index.html');       // -> 'guide/'
outputPathToSlug('index.html');             // -> '/'
outputPathToSlug('de/v1/api/index.html');   // -> 'de/v1/api/'

// Convert to root-relative pathname
outputPathToPathname('guide/index.html');   // -> '/guide/'

// Build full canonical URL
outputPathToCanonical('guide/index.html', 'https://docs.example.com');
// -> 'https://docs.example.com/guide/'

// Collapse double slashes (preserving protocol)
sanitizeUrl('https://docs.example.com//guide'); // -> 'https://docs.example.com/guide'
sanitizeUrl('/foo//bar');                       // -> '/foo/bar'

// Build absolute URL with base, locale, and version prefixes
buildAbsoluteUrl('/', 'de/', 'v1/', 'guide/');  // -> '/de/v1/guide/'

// Normalise user-written markdown hrefs
resolveHref('overview.md');                 // -> 'overview/'
resolveHref('external:https://github.com'); // -> 'https://github.com'
resolveHref('raw:docs/readme.md');          // -> 'docs/readme.md'

// Sandbox untrusted relative paths inside a project or source root
const resolved = safePath(projectRoot, asUserPath(userProvidedPath));
```

`buildContextualUrl` also enforces site-root containment for relative asset references such as `../assets/diagram.png` by stripping leading `../` segments before prepending `relativePathToRoot`.

## Pre-computed Page URLs, `RouteGraph` & `WorkspacePostBuildContext` {#route-graph-and-workspace}

Every `page` object in `onBeforeBuild` and `onPostBuild` includes pre-computed URLs:

```typescript
page.urls.slug       // 'guide/'
page.urls.pathname   // '/guide/'
page.urls.canonical  // 'https://docs.example.com/guide/' (only if config.url is set)
```

### Canonical Route Graph (`onRouteGraph`)

Plugins declaring the `'route-graph'` capability receive a normalised `RouteGraph` once page compilation completes:

```typescript
interface RouteNode {
  outputPath: string;
  pathname: string;
  title: string;
  description?: string;
  localeId?: string;
  versionId?: string;
  projectPrefix?: string;
  frontmatter: Record<string, any>;
  headings?: Array<{ id: string; text: string; level: number }>;
}

interface RouteGraph {
  nodes: RouteNode[];
  byPathname: ReadonlyMap<string, RouteNode>;
}
```

### Workspace Post-Build (`onWorkspacePostBuild`)

Plugins declaring `'workspace-post-build'` run once after every project in a multi-project workspace finishes building:

```typescript
interface WorkspacePostBuildContext {
  workspaceRoot: string;
  outputDir: string;
  config: any;
  projects: Array<{
    title: string;
    prefix: string;
    src: string;
    outputDir: string;
    pageCount: number;
  }>;
  log: (msg: string, status?: string) => void;
}
```

## Client Runtime APIs (`window.docmd`) {#client-runtime-apis}

docmd ships two client-side runtime layers under `window.docmd`:

### 1. Universal Headless Variable Runtime (`docmd-runtime.js`) {#variable-runtime}

Bundled across **all** builds and templates (default Template v2, `classic`, `summer`, custom templates). Powers reactive `{{ user.* }}` and `variables.dynamic` tokens (`<span data-docmd-var="...">`) and live code-snippet personalisation without page reloads:

```javascript
// Read any built-in, config, or dynamic variable
const version = window.docmd.var.get('docmd.version');
const apiKey  = window.docmd.var.get('user.apiKey');

// Update a reactive variable across the DOM and code blocks
window.docmd.var.set('user.apiKey', 'sk_live_123');

// List all registered variables
const allVars = window.docmd.var.list();

// Re-hydrate dynamic markers after SPA navigation
window.docmd.sync();
```

### 2. Live Action & Server Bridge (`/__dev/docmd-api.js`) {#live-server-bridge}

Loaded during `docmd dev` and during `docmd serve` when `serve.actions.enabled: true`. Omitted in static `docmd build` output.

```javascript
if (window.docmd && window.docmd.isLive?.()) {
  // Async heartbeat (system:ping) to verify end-to-end server responsiveness
  const alive = await window.docmd.ping(2000);

  // Call a server-side plugin action handler (returns Promise)
  const result = await window.docmd.call('threads:get-threads', {
    file: 'docs/guide.md',
  });

  // Fire-and-forget event to server
  window.docmd.send('analytics:page-view', {
    path: location.pathname,
  });

  // Subscribe to server-pushed events (e.g. 'system:rebuilt' under serve)
  const unsub = window.docmd.on('threads:updated', (data) => {
    // Handle update
  });

  // Stash context across dev-mode page reloads
  window.docmd.scheduleReload('scroll-restore', { scrollY: window.scrollY });
  window.docmd.afterReload('scroll-restore', (ctx) => window.scrollTo(0, ctx.scrollY));
}
```

## Plugin Loader, Registry, `ProjectStore` & Doctor (`@docmd/runtime`) {#plugin-loader-utilities}

```typescript
import {
  loadPlugins,
  createHookRegistry,
  hooks,
  resolvePluginName,
  resolveTemplateName,
  getPluginErrors,
  getPluginLoadErrors,
  CORE_PLUGINS,
  isCorePlugin,
  runPluginDoctorChecks,
  preflightEnsureRuntimeDeps,
  getProjectStore,
  detectEnvironment,
} from '@docmd/runtime';

// Create an isolated registry for concurrent programmatic builds
const registry = createHookRegistry();

// Load, validate descriptors/capabilities, and register all plugins
const registeredHooks = await loadPlugins(config, {
  resolvePaths: [__dirname],
  isDev: true, // false in static build: omits assets for requiresLiveServer plugins
});

// Pre-flight batch auto-installer for missing official templates, plugins, engines, or docmd-search
await preflightEnsureRuntimeDeps(config, { projectRoot });

// Execute all registered plugin `onDoctorCheck` hooks (used by `docmd doctor`)
const diagnostics = await runPluginDoctorChecks({ projectRoot, config, mode: 'doctor' });

// Environment-aware `.docmd/` project state and progressive file ledger
const store = getProjectStore(projectRoot);
```

## Action Dispatcher & Source Tools (`@docmd/runtime`) {#action-dispatcher}

Used by `docmd dev` and `docmd serve` (when `serve.actions.enabled: true`) to route WebSocket RPC messages to plugin `actions` and `events`. (`createActionDispatcher` and `createSourceTools` are also re-exported from `@docmd/core`.)

```typescript
import {
  createActionDispatcher,
  markFileWrittenByRpc,
  wasWrittenByRpc,
  createSourceTools,
} from '@docmd/runtime';

const dispatcher = createActionDispatcher(
  { actions: hooks.actions, events: hooks.events },
  {
    projectRoot: '/path/to/project',
    config,
    broadcast,
    mode: 'serve', // 'dev' | 'serve'
    requestRebuild: async (files) => { /* ... */ },
  }
);

// Pass caller metadata built from the WebSocket upgrade request
const { result, reload, writtenFiles } = await dispatcher.handleCall(
  'my-plugin:save',
  payload,
  caller
);

// Markdown block-level source editing tools
const source = createSourceTools({ projectRoot: '/path/to/project' });
const blocks = await source.getBlocks('docs/page.md');
const block  = await source.getBlockAt('docs/page.md', [10, 12]);
await source.wrapText('docs/page.md', [10, 12], 'important', 0, '**', '**');
```

Under `mode: 'serve'`, `ctx.writeFile` and `ctx.source` mutations automatically refuse to execute when `ctx.caller.identity` is `null` (when `serve.actions.identityHeader` is unset or absent on the upgrade request).

## Template Resolver (`@docmd/core`) {#template-resolver-api}

Lives in `packages/core/src/engine/template-resolver.ts`. Resolves which `.ejs` file renders a given `TemplateSlot` on a given page.

```typescript
import { resolveTemplate, clearTemplateResolverCache } from '@docmd/core/engine/template-resolver';

const tpl = resolveTemplate({
  type: 'layout',
  pagePath: '/guide/intro.html',
  frontmatter: page.frontmatter,
  config: normalizedConfig,
  localeId: 'en',
  versionId: 'v11',
});
// -> { templatePath: '/abs/.../summer/templates/layout.ejs', source: 'plugin', pluginName: 'template-summer', type: 'layout' }
```

**Resolution order:**

1. `frontmatter.template`: per-page override, wins everything.
2. `config.templates[glob]`: per-section glob map (e.g. `{ "blog/*": "template-blog" }`).
3. `config.template`: top-level site-wide template setting (e.g. `"classic"` or `"summer"`).
4. Built-in default Template v2 from `@docmd/ui`.

Call `clearTemplateResolverCache()` if a plugin mutates `config.template` or `config.templates` at runtime.

```typescript
type TemplateSlot =
  | 'layout' | '404' | 'toc' | 'navigation' | 'footer'
  | 'menubar' | 'options-menu' | 'project-switcher'
  | 'version-dropdown' | 'language-switcher' | 'banner' | 'cookie-consent';
```

## Engine Loader & Task Helpers (`@docmd/runtime`) {#engine-loader-api}

docmd supports three built-in engines (`'js'`, `'rust'`, `'python'`) plus custom engines via `registerEngine`. Runtime engine functions live in `@docmd/runtime`, while engine TypeScript interfaces live in `@docmd/api`.

```typescript
import {
  loadEngine,
  resolveEngine,
  isEngineAvailable,
  getAvailableEngines,
  registerEngine,
  createScopedEngine,
  isDeniedSecretPath,
  shutdownEngines,
  runTask,
  discoverFiles,
  readFilesBatch,
  getGitLog,
  buildSearchIndex,
  chunkText,
  chunkTextBatch,
  quantizeVectors,
  cosineSimilarity,
} from '@docmd/runtime';

// Resolve best available engine from preference list (falls back to 'js' with a warning)
const engine = await resolveEngine(['rust', 'python', 'js']);

// Sandbox an engine instance to a plugin's allowed project/output/cache roots
const scoped = createScopedEngine(engine, { projectRoot, outputDir, cacheDir });

// File & Git helpers (allowlisted across JS, Rust, and Python engines)
const files    = await discoverFiles(engine, './docs', ['.md', '.mdx'], ['drafts/**']);
const contents = await readFilesBatch(engine, files.map(f => f.path));
const gitLogs  = await getGitLog(engine, files.map(f => f.path), 6);

// Semantic vector & chunking helpers
const chunks = await chunkText(engine, markdownText, 'guide.md', 256, 32);
const batch  = await chunkTextBatch(engine, docs, 256, 32);
const { quantized, mins, ranges } = await quantizeVectors(engine, floatVectors, 384);
const topMatches = await cosineSimilarity(engine, queryVector, corpusVectors, 10);

// Clean up persistent worker processes (e.g. Python stdio pool or native handles)
await shutdownEngines();
```

Allowed plugin task types (`ALLOWED_TASK_TYPES`): `file:discover`, `file:read`, `file:readBatch`, `file:write`, `file:exists`, `git:log`, `git:status`, `search:index`, `search:query`, `search:chunk`, `search:chunkBatch`, `search:quantize`, `search:cosine`.

## Bundled Skills & MCP Resource Helpers (`@docmd/skills`) {#skills-helpers}

`@docmd/skills` powers `docmd skills` and exposes the live `docmd://skills/*` MCP resources served by `docmd mcp` (both `stdio` and `POST /mcp`):

```typescript
import {
  ALL_SKILLS,
  USER_DEFAULT_SKILLS,
  listBundledSkillResources,
  readBundledSkill,
  installSkills,
  removeSkills,
  getSkillsStatus,
  detectAgentTargets,
  isDeveloperRepo,
  getSkillsPackageVersion,
  type SkillId,
  type BundledSkillResource,
} from '@docmd/skills';

// Discover all `docmd://skills/<skill>` and `docmd://skills/<skill>/<ref>.md` URIs
const resources = listBundledSkillResources();

// Safely read a bundled SKILL.md or reference file (strict allowlist + path containment)
const skillDoc = readBundledSkill('docmd-dev');
const refDoc   = readBundledSkill('docmd-dev', 'api-dev.md');
```

`readBundledSkill` validates `skillId` against `ALL_SKILLS` (`'docmd-skills' | 'docmd-writer' | 'docmd-dev'`), validates `refName` against `/^[a-z0-9][a-z0-9-]*\.md$/i`, and enforces resolved path containment inside the bundled skills directory.

## TypeScript Types (`@docmd/api`) {#typescript-types}

```typescript
import type {
  // Site configuration
  DocmdConfig,
  UserConfig,
  CustomPaletteConfig,
  BlogConfig,
  // Plugin system
  PluginDescriptor,
  PluginModule,
  PluginPhase,
  PluginHooks,
  Capability,
  PageContext,
  BeforeBuildContext,
  PostBuildContext,
  RouteNode,
  RouteGraph,
  WorkspacePostBuildContext,
  DocConfigShape,
  PageInfoShape,
  // Action/Event & Server system
  ActionCaller,
  ServerHandle,
  ActionContext,
  ActionHandler,
  EventHandler,
  DispatchResult,
  // Source tools
  SourceTools,
  BlockInfo,
  InlineSegment,
  TextLocation,
  // Engine system
  Engine,
  EngineTask,
  EngineResult,
  EngineLoader,
  EngineInitOptions,
  BuiltinTaskType,
  FileDiscoverPayload,
  FileReadBatchPayload,
  GitLogPayload,
  SearchIndexPayload,
  // Assets
  Asset,
  AssetCondition,
  AssetKind,
  AssetPosition,
  ResolvedAsset,
  // Template system
  TemplateSlot,
  TemplateHook,
  TemplateAssetHook,
  TemplateResolutionContext,
  ResolvedTemplate,
  // Doctor diagnostics
  DoctorCheckResult,
  DoctorCheckStatus,
  DoctorContext,
  // URL & Path types
  UrlContext,
  PageUrls,
  UserPath,
  ScopedLogger,
} from '@docmd/api';
```

## See Also {#see-also}

- [plugin-development.md](./plugin-development.md): `definePlugin`, 16 capabilities, declarative `phase`, `onRouteGraph`, `onWorkspacePostBuild`, and `onDoctorCheck`.
- [template-development.md](./template-development.md): `defineTemplate`, `palettes`/`fonts`/`paletteCss`, and slot overrides.
- [engines.md](./engines.md): JS, Rust, and Python engine architecture, per-platform optional binaries, and `binary-publish.yml`.
- [security-and-regression-checklist.md](./security-and-regression-checklist.md): mandatory v0.11.1 pre-ship gate.
