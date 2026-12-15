/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/api
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

// ---------------------------------------------------------------------------
// Plugin Descriptor & Capabilities (§1, §3 of advanced-plugin-plan)
// ---------------------------------------------------------------------------

/** Known hook categories that a plugin can declare. */
export type Capability =
  | 'markdown'
  | 'head'
  | 'body'
  | 'assets'
  | 'post-build'
  | 'actions'
  | 'events'
  | 'translations'
  | 'init'
  | 'build'
  | 'dev'
  | 'server'
  | 'template'
  | 'doctor';

/** Diagnostic check status */
export type DoctorCheckStatus = 'ok' | 'warn' | 'error';

/** Result from a plugin's custom diagnostic/health check */
export interface DoctorCheckResult {
  name: string;
  status: DoctorCheckStatus;
  message: string;
  hint?: string;
  fixable?: boolean;
}

/** Context provided to a plugin's onDoctorCheck hook */
export interface DoctorContext {
  projectRoot: string;
  config: any;
  pluginOptions?: any;
  mode: 'doctor';
}

/**
 * Every plugin should export a `plugin` descriptor.
 * Required starting 0.8.0; currently a soft deprecation warning is
 * emitted when missing.
 */
export interface PluginDescriptor {
  /** Unique identifier for this plugin. */
  name: string;
  /** Semver version string (optional; defaults to package.json version). */
  version?: string;
  /** Declared hook categories this plugin uses. */
  capabilities: Capability[];
  /**
   * Whether this plugin requires an active docmd live development server.
   * When true, client assets and scripts are automatically omitted during static builds (`docmd build`).
   */
  requiresLiveServer?: boolean;
  /**
   * Optional default asset trigger condition for all assets declared by this plugin.
   * Any asset returned by `getAssets()` without its own `condition` inherits `triggers`,
   * and when zero pages match, the build pipeline skips copying its file assets as well.
   */
  triggers?: AssetCondition;
  /**
   * Built-in color palette keys supported by a template plugin (e.g. `['default', 'sky', 'ruby', 'retro']`).
   * Used by docmd for validation, discovery, and auto-loading `paletteCss`.
   */
  palettes?: string[];
  /**
   * Built-in typography preset keys supported by a template plugin (e.g. `['default', 'editorial', 'mono']`).
   */
  fonts?: string[];
  /**
   * Optional path to a single lightweight palette/font stylesheet for a template plugin.
   * Loaded automatically at `maxTemplateCssPriority + 1` ONLY when a non-default palette or font is active.
   */
  paletteCss?: string;
}

// ---------------------------------------------------------------------------
// Action / Event system (RPC)
// ---------------------------------------------------------------------------

/**
 * Context provided to plugin action and event handlers.
 *
 * Contains file I/O helpers, source editing tools, and project metadata.
 * All file operations are sandboxed to the project root directory.
 */
export interface ActionContext {
  /** Absolute path to the project root directory. */
  projectRoot: string;
  /** Current docmd site configuration. */
  config: any;
  /** Read a file relative to the project root. */
  readFile(relativePath: string): Promise<string>;
  /**
   * Absolute docs source directory of the project that holds `relativePath`, found the way `readFile`
   * finds the file. Under a workspace, that subproject's own `src`; otherwise, and for a path no
   * subproject holds, `<projectRoot>/<config.src>`. Optional only for hand-built contexts.
   */
  docsRootOf?(relativePath?: string): string;
  /** Write a file relative to the project root. Sets the modification flag. */
  writeFile(relativePath: string, content: string): Promise<void>;
  /** Read a file as an array of lines. */
  readFileLines(relativePath: string): Promise<string[]>;
  /** Broadcast an event to all connected browser clients. */
  broadcast(event: string, data: any): void;
  /** Source editing tools for block-level markdown manipulation. */
  source: SourceTools;
  /** Execute a generic function inside the multi-threaded worker pool. */
  runWorkerTask<T = any>(modulePath: string, functionName: string, args: any[]): Promise<T>;
  /** Which command hosts this call. Handlers that write production data check `mode === 'serve'` before trusting `caller.headers`. */
  mode: 'dev' | 'serve';
  /** The caller of this action/event. Always present when dispatched by an action host. */
  caller: ActionCaller;
  /**
   * Same as `ServerHandle.rebuild`, for rebuilds the handler needs beyond its own writes (which the host rebuilds automatically in serve mode).
   * Under `docmd dev` in a workspace (several projects in one dev server) this always rejects, because there is no per-project rebuild.
   * The workspace watcher rebuilds and reloads on file changes, so write the source files and let the watcher pick them up, and catch the rejection if the handler may run there.
   */
  requestRebuild(files?: string[]): Promise<void>;
}

/**
 * Who is calling an action or event. Built by the action host from the
 * WebSocket upgrade request, once per connection. The host passes headers
 * through unmodified except for lower-casing (Node does this) and removing
 * `cookie`/`set-cookie`. It does not validate them: a plugin that reads an
 * identity header must document that only a trusted reverse proxy may set it,
 * and must refuse writes when its configured header is absent.
 *
 * Under `docmd serve` the host has one trusted identity source of its own,
 * `serve.actions.identityHeader`; its value is `identity`, and the host
 * refuses `ctx.writeFile` / `ctx.source` writes from callers without one.
 */
export interface ActionCaller {
  /** Transport the call arrived on; 'local' when a host called the dispatcher without a caller. */
  transport: 'websocket' | 'local';
  /** Lower-cased header names → values of the upgrade request; multi-value headers joined with ", ". Never contains `cookie` or `set-cookie`. */
  headers: Readonly<Record<string, string>>;
  /** `Origin` header of the upgrade request, already accepted by the host's allowlist; null if the host did not require one (never null in serve). */
  origin: string | null;
  /** `req.socket.remoteAddress` as seen by this process; behind a proxy this is the proxy. */
  remoteAddress: string | null;
  /** Opaque id, stable for the life of the socket; lets a plugin correlate calls from one tab. */
  connectionId: string;
  /** Epoch ms when the connection was accepted. */
  connectedAt: number;
  /**
   * Value of the host's trusted identity header (`serve.actions.identityHeader`)
   * on the upgrade request; null when the host has none configured (always
   * in dev) or the request did not carry it or sent it empty.
   */
  identity: string | null;
}

/** Handle given to `onServerReady`. Lives as long as the server; `rebuild` is serialised and coalesced by the host. */
export interface ServerHandle {
  mode: 'dev' | 'serve';
  projectRoot: string;
  config: ActionContext['config'];
  /**
   * Rebuild the given source files (absolute or project-relative); no argument = full rebuild. Resolves after the build containing them finishes; rejects if that build failed.
   * Under `docmd dev` in a workspace (several projects in one dev server) this always rejects, because there is no per-project rebuild.
   * The workspace watcher rebuilds and reloads on file changes, so write the source files and let the watcher pick them up instead of calling `rebuild`.
   */
  rebuild(files?: string[]): Promise<void>;
  /** Push `{type:'event', name, data}` to every open client. */
  broadcast(event: string, data: unknown): void;
  /** Register a callback the host awaits during graceful shutdown (stop timers, flush). */
  onShutdown(fn: () => void | Promise<void>): void;
}

/**
 * Handler for a named plugin action (WebSocket RPC).
 * Returns a result that is sent back to the browser client.
 */
export type ActionHandler = (payload: any, ctx: ActionContext) => Promise<any>;

/** Handler for a fire-and-forget plugin event. */
export type EventHandler = (data: any, ctx: ActionContext) => void;

/** Result of dispatching an action call. */
export interface DispatchResult {
  result: any;
  reload: boolean;
  /** Absolute paths written through ctx.writeFile / ctx.source during this call. */
  writtenFiles: string[];
}

// ---------------------------------------------------------------------------
// Source Editing Tools
// ---------------------------------------------------------------------------

/**
 * Source editing tools that translate rendered-output references
 * (block IDs, text offsets) back to raw markdown source positions.
 */
export interface SourceTools {
  /** Get block content and inline segments at a given source map reference. */
  getBlockAt(file: string, blockRef: [number, number], options?: { textOffset?: number }): Promise<BlockInfo>;
  /** Locate text within a block and return its source position. */
  findText(file: string, blockRef: [number, number], text: string, textOffset?: number): Promise<TextLocation | null>;
  /** Wrap text within a block with syntax markers (e.g., `==`, `**`). */
  wrapText(file: string, blockRef: [number, number], text: string, textOffset: number, before: string, after: string): Promise<void>;
  /** Insert markdown content after a block. */
  insertAfter(file: string, blockRef: [number, number], content: string): Promise<void>;
  /** Replace an entire block's source lines. */
  replaceBlock(file: string, blockRef: [number, number], content: string): Promise<void>;
  /** Remove a block's source lines. */
  removeBlock(file: string, blockRef: [number, number]): Promise<void>;
  /**
   * Enumerate every top-level block in a file (D-H4). Returns
   * `BlockInfo[]` with `line.start` and `line.end` populated — the
   * other methods can then be called with the returned blockRef.
   * Blocks are delimited by blank lines (a paragraph-level split
   * that handles the common case of editing a single paragraph or
   * list at a time).
   */
  getBlocks(file: string): Promise<BlockInfo[]>;
}

/** Information about a block in the markdown source. */
export interface BlockInfo {
  id: string | null;
  line: { start: number; end: number };
  raw: string;
  textContent: string;
  segments: InlineSegment[];
  cursor: InlineSegment | null;
  ancestors: any[];
}

/** A contiguous run of text content with optional surrounding syntax. */
export interface InlineSegment {
  text: string;
  rawOffset: number;
  rawLength: number;
  syntax: [string, string] | null;
}

/** Source position of located text within a block. */
export interface TextLocation {
  line: number;
  startCol: number;
  endCol: number;
  rawText: string;
  wrappingSyntax: { before: string | null; after: string | null };
}

// ---------------------------------------------------------------------------
// Plugin Module Interface
// ---------------------------------------------------------------------------

/**
 * Interface for a docmd plugin module.
 *
 * Plugins can export any combination of build-time hooks and runtime
 * action/event handlers.
 */
export interface PluginModule {
  /** Plugin descriptor (required starting 0.8.0). */
  plugin?: PluginDescriptor;
  /** Extend the markdown-it parser instance. */
  markdownSetup?(md: any, options?: any): void;
  /** Inject meta/link tags into the HTML head. */
  generateMetaTags?(config: any, page: any, relativePathToRoot: string): string | Promise<string>;
  /** Inject scripts into head and/or body. */
  generateScripts?(config: any, options?: any): { headScriptsHtml?: string; bodyScriptsHtml?: string };
  /**
   * Declare local or remote assets used by the generated site.
   *
   * Local assets use `path`/`url` (or legacy `src`/`dest`) and are copied
   * before pages are rendered. URL-only assets are referenced directly.
   * Implementations may resolve their declarations asynchronously.
   */
  getAssets?(options?: any): Asset[] | Promise<Asset[]>;
  /** Run logic before HTML generation, after markdown parsing. */
  onBeforeBuild?(ctx: BeforeBuildContext): Promise<void>;
  /** Run logic after all HTML files are generated. */
  onPostBuild?(ctx: PostBuildContext): Promise<void>;
  /** Locale-specific UI string overrides. */
  translations?(localeId: string, options?: any): Record<string, string>;
  /** Named action handlers for WebSocket RPC calls from the browser. */
  actions?: Record<string, ActionHandler>;
  /** Named event handlers for fire-and-forget messages from the browser. */
  events?: Record<string, EventHandler>;
  /** Whether this plugin should run on noStyle pages (default: true). */
  noStyle?: boolean;

  // --- Lifecycle Hooks ---
  /** Read/modify normalized config right after initialization. */
  onConfigResolved?(config: any): void | Promise<void>;
  /** Access the dev server instance. */
  onDevServerReady?(server: any, wss: any): void | Promise<void>;
  /** Server handle, called by the shared host in both dev and serve. Requires the `server` capability. */
  onServerReady?(handle: ServerHandle): void | Promise<void>;
  /** Modify raw markdown before parsing. Called per page. */
  onBeforeParse?(src: string, frontmatter: any, filePath?: string): string | Promise<string>;
  onAfterParse?(html: string, frontmatter: any, filePath?: string): string | Promise<string>;
  /**
   * Called BEFORE template rendering. Receives the page context including
   * `sourcePath` (absolute path to the source .md file), `frontmatter`,
   * and `html`. Mutations are reflected in the rendered output.
   *
   * This is the right hook for plugins that need to inject data derived
   * from the source file (e.g. reading frontmatter, computing metadata)
   * before the template runs.
   */
  onBeforeRender?(page: PageContext): void | Promise<void>;
  /** Access fully assembled page object before write. */
  onPageReady?(page: any): void | Promise<void>;

  // --- Template System (new in 0.8.7) ---
  /**
   * Template file overrides. Requires the `template` capability on the
   * plugin descriptor. The resolver in @docmd/ui merges these with the
   * default templates shipped with the core, falling back to the default
   * for any slot the plugin does not provide.
   */
  templates?: TemplateHook[];
  /**
   * CSS/JS asset bundles shipped with the template. Requires the `template`
   * capability. Loaded at priority 10 by default so user customCss (15) wins.
   */
  templateAssets?: TemplateAssetHook[];

  /**
   * Custom diagnostic tests and health checks for `docmd doctor`.
   */
  onDoctorCheck?(ctx: DoctorContext): DoctorCheckResult[] | Promise<DoctorCheckResult[]>;
}

// ---------------------------------------------------------------------------
// Page Context — available in onBeforeRender
// ---------------------------------------------------------------------------

/**
 * Page context object passed to `onBeforeRender`.
 * Always includes `sourcePath` so plugins can read the source file,
 * compute file-based metadata, and inject it before templating.
 */
export interface PageContext {
  /** Absolute path to the source .md file. Always set. */
  sourcePath: string;
  /** Parsed frontmatter object. Plugins may mutate this. */
  frontmatter: Record<string, any>;
  /** Rendered HTML body (between template slots). Plugins may mutate this. */
  html: string;
  /** Locale id active for this page. */
  localeId?: string;
  /** Version id active for this page (if versioning enabled). */
  versionId?: string;
  /** Relative path from the output file to the site root. */
  relativePathToRoot?: string;
  /** Execute a generic function inside the multi-threaded worker pool. */
  runWorkerTask<T = any>(modulePath: string, functionName: string, args: any[]): Promise<T>;
}

// ---------------------------------------------------------------------------
// Build Contexts
// ---------------------------------------------------------------------------

export interface NavItem {
  title: string;
  path?: string;
  icon?: string;
  external?: boolean;
  collapsible?: boolean;
  collapsed?: boolean;
  badge?: string;
  children?: NavItem[];
  [key: string]: any;
}

export interface LogoConfig {
  light?: string;
  dark?: string;
  alt?: string;
  href?: string;
  height?: string;
}

export interface CustomPaletteConfig {
  accent?: string;
  accentHover?: string;
  accentDark?: string;
  accentHoverDark?: string;
  bg?: string;
  bgDark?: string;
  surface?: string;
  surfaceDark?: string;
  [key: string]: string | undefined;
}

export interface ThemeConfig {
  /** Built-in palette name (e.g. `'default'`, `'ocean'`, `'forest'`, `'amber'`, `'rose'`, `'slate'`, `'sky'`, `'ruby'`, `'retro'`) or custom palette tokens. */
  palette?: string | CustomPaletteConfig;
  /** Built-in typography preset (e.g. `'default'`, `'editorial'`, `'mono'`). */
  font?: string;
  /** Initial appearance mode. */
  appearance?: 'light' | 'dark' | 'system';
  /** Legacy alias for `appearance`. */
  defaultMode?: 'light' | 'dark' | 'system';
  /** Show the light/dark mode toggle button. */
  enableModeToggle?: boolean;
  /** Additional user CSS files (relative to project root). */
  customCss?: string[];
  /** Additional user JS files (relative to project root). */
  customJs?: string[];
  /** Code copy button toggle. */
  codeCopy?: boolean;
  /** Legacy theme name (automatically maps `sky`/`ruby`/`retro` to classic template palettes). */
  name?: string;
  [key: string]: any;
}

export interface BannerConfig {
  enabled?: boolean;
  position?: 'top' | 'sidebar-top' | 'sidebar-bottom' | 'toc-top' | 'toc-bottom';
  variant?: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
  icon?: string;
  text?: string;
  link?: { text: string; url: string; external?: boolean };
  image?: string;
  dismissible?: boolean;
  [key: string]: any;
}

export interface LayoutConfig {
  spa?: boolean;
  breadcrumbs?: boolean;
  focusMode?: boolean;
  print?: boolean;
  titleSeparator?: string;
  titleAppend?: boolean;
  header?: { enabled?: boolean; [key: string]: any };
  sidebar?: {
    enabled?: boolean;
    collapsible?: boolean;
    defaultCollapsed?: boolean;
    position?: 'left' | 'right';
    [key: string]: any;
  };
  toc?: {
    enabled?: boolean;
    title?: string;
    depth?: number;
    [key: string]: any;
  };
  menubar?: {
    enabled?: boolean;
    position?: 'top' | 'header';
    items?: Array<{ label: string; url: string; icon?: string; external?: boolean; children?: any[] }>;
    [key: string]: any;
  };
  optionsMenu?: {
    position?: 'header' | 'menubar' | 'sidebar-top' | 'sidebar-bottom';
    components?: {
      search?: boolean;
      theme?: boolean;
      sponsor?: string | boolean;
      focusMode?: boolean;
      print?: boolean;
      language?: boolean;
      [key: string]: any;
    };
    [key: string]: any;
  };
  copyWidgets?: {
    enabled?: boolean;
    raw?: boolean;
    context?: boolean;
    aiShare?: boolean;
    [key: string]: any;
  };
  banner?: BannerConfig;
  banners?: Partial<Record<'top' | 'sidebar-top' | 'sidebar-bottom' | 'toc-top' | 'toc-bottom', BannerConfig>>;
  footer?: FooterConfig;
  [key: string]: any;
}

export interface FooterConfig {
  style?: 'minimal' | 'complete';
  copyright?: string;
  branding?: boolean;
  description?: string;
  columns?: Array<{
    title: string;
    links: Array<{ text: string; url: string; icon?: string; external?: boolean }>;
  }>;
  [key: string]: any;
}

export interface VersionsConfig {
  current: string;
  position?: 'sidebar-top' | 'sidebar-bottom' | 'header';
  all: Array<{
    id: string;
    dir: string;
    label: string;
    navigation?: NavItem[];
    [key: string]: any;
  }>;
  [key: string]: any;
}

export interface I18nConfig {
  default: string;
  position?: 'sidebar-top' | 'sidebar-bottom' | 'header';
  stringMode?: boolean;
  locales: Array<{
    id: string;
    label: string;
    dir?: 'ltr' | 'rtl';
    strings?: Record<string, string>;
    [key: string]: any;
  }>;
  [key: string]: any;
}

export interface WorkspaceProject {
  title: string;
  prefix: string;
  src: string;
  icon?: string;
  hidden?: boolean;
  group?: string;
  [key: string]: any;
}

export interface WorkspaceProjectGroup {
  group: string;
  items: WorkspaceProject[];
}

export interface WorkspaceConfig {
  name?: string;
  assets?: string;
  switcher?: {
    enabled?: boolean;
    position?: 'header' | 'sidebar-top' | 'sidebar-bottom';
    [key: string]: any;
  };
  projects?: Array<WorkspaceProject | WorkspaceProjectGroup>;
  [key: string]: any;
}

export interface SecurityConfig {
  html?: 'allow' | 'escape' | 'strip';
  allowEnv?: string[];
  [key: string]: any;
}

export interface MarkdownConfig {
  breaks?: boolean;
  linkify?: boolean;
  typographer?: boolean;
  linkifyDefaultScheme?: 'https' | 'http';
  headingIds?: 'nested' | 'github';
  [key: string]: any;
}

export interface EditLinkConfig {
  enabled?: boolean;
  baseUrl?: string;
  text?: string;
}

export interface ServeConfig {
  port?: number;
  host?: string;
  actions?: {
    enabled?: boolean;
    identityHeader?: string;
    allowedOrigins?: string[];
    [key: string]: any;
  };
  [key: string]: any;
}

/**
 * Full user-facing configuration interface for `docmd.config.ts` / `docmd.config.js` / `docmd.config.json`.
 *
 * @example
 * ```ts
 * import { defineConfig, type UserConfig } from '@docmd/core';
 *
 * const config: UserConfig = defineConfig({
 *   title: 'My Docs',
 *   template: 'default',
 *   theme: { palette: 'ocean', appearance: 'system' },
 * });
 *
 * export default config;
 * ```
 */
export interface BlogConfig {
  /** Enable or disable blog features globally (default: `true`). */
  enabled?: boolean;
  /** Feed title for generated RSS/Atom feed (defaults to `<siteTitle> Blog`). */
  title?: string;
  /** Feed description for generated RSS/Atom feed. */
  description?: string;
  /** Blog base path relative to site root (default: `'/blog'`). */
  path?: string;
  /** Auto-generate RSS 2.0 feed at `<path>/feed.xml` when articles exist (default: `true`). */
  rss?: boolean;
  /** Show the RSS pill alongside llms.txt / OKF / Sitemap in the footer (default: `true`). */
  rssInFooter?: boolean;
  /** Maximum recent posts rendered in the left article rail (default: `12`). */
  railLimit?: number;
  /** Show sticky social share buttons on `layout: article` pages by default (default: `true`). */
  share?: boolean;
  /** Show chronological Newer/Older post navigation at article footer by default (default: `true`). */
  pageNavigation?: boolean;
  /** Show left recent-posts rail on `layout: article` pages by default (default: `true`). */
  articleList?: boolean;
  [key: string]: any;
}

export interface UserConfig {
  /** Optional JSON Schema URI for editor validation in `docmd.config.json`. */
  $schema?: string;
  /** Site title shown in `<title>`, top bar, and SEO metadata. */
  title?: string;
  /** Canonical public site URL (e.g. `https://docs.example.com`). */
  url?: string;
  /** Subpath deployment base (e.g. `'/docs/'`). Defaults to `'/'`. */
  base?: string;
  /** Markdown source directory (defaults to `'docs'`). */
  src?: string;
  /** Build output directory (defaults to `'site'`). */
  out?: string;
  /** Path to favicon asset. */
  favicon?: string;
  /** Site logo configuration (light/dark variants). */
  logo?: LogoConfig;
  /** Active template name (e.g. `'default'`, `'classic'`, `'summer'`, or npm package name). */
  template?: string;
  /** Visual palette, typography, appearance, and custom assets. */
  theme?: ThemeConfig;
  /** Shell layout, header, sidebar, TOC, breadcrumbs, banners, and footer options. */
  layout?: LayoutConfig;
  /** Top-level footer config (shorthand for `layout.footer`). */
  footer?: string | FooterConfig;
  /** Explicit sidebar navigation tree. */
  navigation?: NavItem[];
  /** Auto-generate navigation from folder structure when `navigation` is omitted. */
  autoNav?: boolean | Record<string, any>;
  /** Infer page H1 title automatically when frontmatter `title` is omitted. */
  autoTitleFromH1?: boolean;
  /** Enable Prev/Next page navigation links at the bottom of pages. */
  pageNavigation?: boolean;
  /** Enable copy buttons on fenced code blocks. */
  copyCode?: boolean;
  /** Built-in search toggle or configuration. */
  search?: boolean | Record<string, any>;
  /** Minify generated HTML/CSS/JS output. */
  minify?: boolean;
  /** Strict build validation (fail on broken links or config errors). */
  strict?: boolean;
  /** "Edit this page" link configuration. */
  editLink?: EditLinkConfig;
  /** Plugin configuration map keyed by plugin short name or package name. */
  plugins?: Record<string, any>;
  /** Multi-version documentation configuration. */
  versions?: VersionsConfig;
  /** Multi-language / i18n configuration. */
  i18n?: I18nConfig;
  /** Multi-project workspace configuration. */
  workspace?: WorkspaceConfig;
  /** Shorthand project list for multi-project root workspace configs. */
  projects?: Array<WorkspaceProject | WorkspaceProjectGroup>;
  /** Client-side and server-side URL redirect map (`{ '/old': '/new' }`). */
  redirects?: Record<string, string>;
  /** Custom 404 page configuration. */
  notFound?: { title?: string; content?: string; [key: string]: any };
  /** Static files/folders copied verbatim to site root. */
  static?: string | string[] | boolean;
  /** Markdown parser options. */
  markdown?: MarkdownConfig;
  /** Security and HTML sanitization policy. */
  security?: SecurityConfig;
  /** Global template/page interpolation variables (object or file path). */
  variables?: string | Record<string, any>;
  /** Build acceleration engine (`'js'`, `'rust'`, `'python'`, or `'auto'`). */
  engine?: string;
  /** Production server (`docmd serve`) configuration. */
  serve?: ServeConfig;
  /** docmd Cloud integration settings. */
  cloud?: Record<string, any>;
  /** Cookie consent banner configuration. */
  cookie?: Record<string, any>;
  /** Sponsor link configuration. */
  sponsor?: string | { enabled?: boolean; url?: string; [key: string]: any };
  /** Blog & editorial articles configuration (RSS feed, rail limit, share defaults). */
  blog?: BlogConfig;
  /** Additional user CSS files (root shorthand). */
  customCss?: string[];
  /** Additional user JS files (root shorthand). */
  customJs?: string[];
  /** Legacy v2 aliases preserved for backwards compatibility. */
  siteTitle?: string;
  siteUrl?: string;
  srcDir?: string;
  outputDir?: string;
  focusMode?: boolean;
  print?: boolean;
  [key: string]: any;
}

/**
 * Alias for `UserConfig` so both `UserConfig` and `DocmdConfig` are supported
 * across TypeScript configs and plugins.
 */
export type DocmdConfig = UserConfig;

/**
 * Canonical resolved config shape passed to plugin hooks.
 * Always guarantees a resolved `title` string.
 */
export interface DocConfigShape extends UserConfig {
  title: string;
}

export interface PageInfoShape {
  sourcePath: string;
  outputPath: string;
  frontmatter: Record<string, any>;
  htmlContent?: string;
  rawMarkdown?: string;
  headings?: Array<{ id: string; text: string; level: number }>;
  urls?: Record<string, string>;
  urlContext?: Record<string, any>;
  config?: DocConfigShape;
  [key: string]: any;
}

/** Context provided to onBeforeBuild hooks. */
export interface BeforeBuildContext {
  config: DocConfigShape;
  pages: PageInfoShape[];
  tui: any; // @docmd/tui instance for progress bars and spinners
  options: any;
  /** Sandboxed, capability-aware build engine scoped to this project and plugin. */
  engine?: Engine;
  /** Isolated cache directory under `.docmd/cache/plugins/<name>` (null if read-only FS). */
  cacheDir?: string | null;
  /** Environment-aware `.docmd/` project state and progressive file ledger store. */
  projectStore?: any;
  /** Execute a generic function inside the multi-threaded worker pool. */
  runWorkerTask<T = any>(modulePath: string, functionName: string, args: any[]): Promise<T>;
}

/** Context provided to onPostBuild hooks. */
export interface PostBuildContext {
  config: DocConfigShape;
  pages: PageInfoShape[];
  outputDir: string;
  /**
   * Plugin and template assets resolved once for this build.
   *
   * This is not a manifest of every file in `outputDir`: core, theme, and
   * user asset directories are copied separately, and post-build plugins may
   * create additional files. Conditions describe per-page injection; local
   * declarations participate in one site-wide copy phase. Asset fields the
   * current core pipeline does not consume, including `inline` and `hash`,
   * are omitted. Declaration order and duplicates are preserved; rendering
   * applies position/priority ordering, and output paths are not guaranteed
   * to be unique.
   */
  readonly resolvedAssets: readonly ResolvedAsset[];
  tui: any; // @docmd/tui instance for progress bars and spinners
  log: (msg: string, status?: 'DONE' | 'SKIP' | 'FAIL' | 'WAIT') => void;
  options: any;
  /** Sandboxed, capability-aware build engine scoped to this project and plugin. */
  engine?: Engine;
  /** Isolated cache directory under `.docmd/cache/plugins/<name>` (null if read-only FS). */
  cacheDir?: string | null;
  /** Environment-aware `.docmd/` project state and progressive file ledger store. */
  projectStore?: any;
  /** Execute a generic function inside the multi-threaded worker pool. */
  runWorkerTask<T = any>(modulePath: string, functionName: string, args: any[]): Promise<T>;
}

// ---------------------------------------------------------------------------
// Hook Registry Shape
// ---------------------------------------------------------------------------

/** The shape of the hooks object maintained by the plugin loader. */
export interface PluginHooks {
  markdownSetup: ((md: any) => void)[];
  injectHead: ((config: any, pageContext: any, root?: string) => string | Promise<string>)[];
  injectBody: ((config: any, pageContext: any, root?: string) => string | Promise<string>)[];
  onBeforeBuild: ((ctx: BeforeBuildContext) => Promise<void>)[];
  onPostBuild: ((ctx: PostBuildContext) => Promise<void>)[];
  assets: (() => Asset[] | Promise<Asset[]>)[];
  translations: ((localeId: string) => Record<string, string> | Promise<Record<string, string>>)[];
  actions: Record<string, ActionHandler>;
  events: Record<string, EventHandler>;

  // Lifecycle Hooks
  onConfigResolved: ((config: any) => void | Promise<void>)[];
  onDevServerReady: ((server: any, wss: any) => void | Promise<void>)[];
  /** Rejects when a plugin's hook throws; the host decides to log (dev) or fail (serve). */
  onServerReady: ((handle: ServerHandle) => void | Promise<void>)[];
  onBeforeParse: ((src: string, frontmatter: any, filePath?: string) => string | Promise<string>)[];
  onAfterParse: ((html: string, frontmatter: any, filePath?: string) => string | Promise<string>)[];
  /** Called before template rendering. Receives full PageContext. */
  onBeforeRender: ((page: PageContext) => void | Promise<void>)[];
  onPageReady: ((page: any) => void | Promise<void>)[];

  // Template System (new in 0.8.7)
  /** Template file overrides registered by template plugins. */
  templates: TemplateHook[];
  /** Asset bundles registered by template plugins. */
  templateAssets: TemplateAssetHook[];
  /** Palette/font metadata registered by template plugins via PluginDescriptor. */
  templateMeta: Array<{
    name: string;
    palettes: string[];
    fonts: string[];
    paletteCss?: string;
    maxCssPriority: number;
  }>;
  /** Diagnostic tests registered by plugins for docmd doctor. */
  onDoctorCheck: Array<{ pluginName: string; fn: (ctx: DoctorContext) => DoctorCheckResult[] | Promise<DoctorCheckResult[]> }>;
}

// ---------------------------------------------------------------------------
// Engine Interface (§ Engine Abstraction Layer)
// ---------------------------------------------------------------------------

/**
 * Task definition for engine execution.
 * Engines receive tasks and return results - they don't know or care
 * what the task does, they just execute it.
 */
export interface EngineTask {
  /** Task type identifier (e.g., 'file:discover', 'git:log', 'search:index') */
  type: string;
  /** Task payload - any serializable data */
  payload: any;
  /** Optional timeout in milliseconds */
  timeout?: number;
}

/**
 * Result from an engine task execution.
 */
export interface EngineResult<T = any> {
  /** Whether the task succeeded */
  success: boolean;
  /** Result data if successful */
  data?: T;
  /** Error message if failed */
  error?: string;
  /** Execution time in milliseconds */
  duration?: number;
}

/**
 * Engine interface for pluggable build acceleration.
 *
 * Engines are simple task executors - they receive a task and return a result.
 * The API layer controls what tasks are allowed and how they're structured.
 * This keeps engines language-agnostic and allows any tool (docmd, docmd-search, etc.)
 * to use them without tight coupling.
 *
 * @example
 * ```typescript
 * const engine = await loadEngine('rust');
 * const result = await engine.run({ type: 'file:discover', payload: { dir: './docs' } });
 * if (result.success) {
 *   console.log('Found files:', result.data);
 * }
 * ```
 */
export interface Engine {
  /** Engine descriptor with name and version. */
  readonly name: string;
  readonly version?: string;
  
  /**
   * Execute a task and return the result.
   * This is the only method engines need to implement.
   * 
   * @param task - The task to execute
   * @returns The result of the task execution
   */
  run<T = any>(task: EngineTask): Promise<EngineResult<T>>;
  
  /**
   * Check if the engine supports a given task type.
   * Optional - if not implemented, engine assumes it can try any task.
   */
  supports?(taskType: string): boolean;
  
  /**
   * Initialize the engine. Called once before first use.
   */
  init?(options?: EngineInitOptions): Promise<void>;
  
  /**
   * Clean up resources. Called when the engine is no longer needed.
   */
  destroy?(): Promise<void>;
  shutdown?(): Promise<void> | void;
}

/**
 * Options passed to engine initialization.
 */
export interface EngineInitOptions {
  /** Project root directory. */
  projectRoot?: string;
  /** Enable debug logging. */
  debug?: boolean;
}

/**
 * Engine loader function type.
 */
export type EngineLoader = () => Promise<Engine | null>;

/**
 * Registry of available engine loaders.
 */
export const engineRegistry: Map<string, EngineLoader> = new Map();

/**
 * Register an engine loader.
 */
export function registerEngine(name: string, loader: EngineLoader): void {
  engineRegistry.set(name, loader);
}

// ---------------------------------------------------------------------------
// Task Types (defined by API, not engines)
// ---------------------------------------------------------------------------

/**
 * Built-in task types that the API layer supports.
 * Engines don't define these - the API does.
 */
export type BuiltinTaskType =
  // File operations
  | 'file:discover'      // Discover files in directory tree
  | 'file:read'          // Read single file
  | 'file:readBatch'     // Read multiple files
  | 'file:write'         // Write file
  | 'file:exists'        // Check if file exists
  // Git operations
  | 'git:log'            // Get git log for file(s)
  | 'git:status'         // Get git status
  // Search operations
  | 'search:index'       // Build search index
  | 'search:query'       // Query search index
  | 'search:chunk'       // Chunk a markdown document
  | 'search:chunkBatch'  // Chunk multiple markdown documents
  | 'search:quantize'    // Float32 -> Int8 vector quantization
  | 'search:cosine'      // Cosine similarity top-K
  // Generic
  | 'exec:script';       // Execute arbitrary script

/**
 * Payload for file:discover task.
 */
export interface FileDiscoverPayload {
  dir: string;
  extensions?: string[];
  exclude?: string[];
}

/**
 * Payload for file:readBatch task.
 */
export interface FileReadBatchPayload {
  paths: string[];
}

/**
 * Payload for git:log task.
 */
export interface GitLogPayload {
  filePaths: string[];
  maxCommits?: number;
}

/**
 * Payload for search:index task.
 */
export interface SearchIndexPayload {
  documents: Array<{
    id: string;
    title: string;
    content: string;
    path: string;
    locale?: string;
    version?: string;
  }>;
}

// ---------------------------------------------------------------------------
// Asset Declaration (typed, used by getAssets + template assets)
// ---------------------------------------------------------------------------

/** Asset kind. `static` copies the file verbatim; `css`/`js` emit <link>/<script>. */
export type AssetKind = 'css' | 'js' | 'static';

/** Where an asset is injected in the page. */
export type AssetPosition = 'head' | 'body' | 'footer';

/**
 * Asset descriptor returned by `getAssets()` or declared in a template.
 *
 * `priority` controls load order. Lower loads first, higher loads last.
 *   - `0`   base (e.g. docmd-main.css)
 *   - `5`   theme colour overlay (e.g. theme-sky.css)
 *   - `10`  template structure
 *   - `15`  user customCss / customJs (always wins)
 *   - `20`  other plugins
 *
 * Templates MUST NOT use `!important` in CSS so that customCss overrides
 * remain authoritative.
 */
export interface Asset {
  /** Asset kind. */
  type: AssetKind;
  /** Local source path. Relative plugin paths are resolved from the process working directory. */
  path?: string;
  /** Public URL/path where the asset will be served from. */
  url?: string;
  /** Load order. Lower = earlier. Defaults to 20 for plugin assets. */
  priority?: number;
  /** Where in the document to inject. Plugin assets historically default to `body`. */
  position?: AssetPosition;
  /** Reserved for future use; the current core asset pipeline does not apply this field. */
  hash?: string;
  /** Reserved for future use; the current core asset pipeline does not apply this field. */
  inline?: string;

  /**
   * Optional condition for conditional loading. When set, the asset's `<link>`
   * or `<script>` tag is only emitted on pages where the condition matches.
   *
   * Omit this field (or leave `condition` undefined) to keep the legacy
   * behaviour: include the asset on every page.
   *
   * Evaluated per page at build time, so the cost is paid once during the
   * build, not at runtime. Conditional assets still have their files copied
   * to the output directory as usual — only the HTML tag is skipped when the
   * condition fails.
   *
   * @example  Only load mermaid on pages that actually have a diagram block
   * ```ts
   * {
   *   src: 'init-mermaid.js',
   *   dest: 'assets/js/init-mermaid.js',
   *   type: 'js',
   *   position: 'body',
   *   attributes: { type: 'module' },
   *   condition: { pageHtmlMatches: 'class="mermaid"' }
   * }
   * ```
   */
  condition?: AssetCondition;

  // --- Legacy aliases (deprecated; kept for backwards compat with 0.8.x) ---
  /** @deprecated Use `path`. */
  src?: string;
  /** @deprecated Use `url`. */
  dest?: string;
  /** @deprecated Use `position`. */
  location?: 'head' | 'body' | 'none';
  /** Extra attributes to add to the generated `<link>` or `<script>` tag. */
  attributes?: Record<string, string | boolean>;
  /** Opt out of production minification for this specific asset when set to `false`. */
  minify?: boolean;
}

/**
 * Predicate evaluated against the rendered page to decide whether a
 * conditional asset should be injected. All keys present in the condition
 * must match (logical AND). Within a key, multiple values are OR-ed.
 */
export interface AssetCondition {
  /**
   * The asset is injected only if the page's HTML (post-markdown, pre-template)
   * contains at least one of the given substrings. Use this to gate JS bundles
   * that init a specific markup — e.g. `class="mermaid"` for mermaid blocks,
   * `class="katex"` for KaTeX math, etc.
   *
   * Substring (not selector) so the check stays O(n) and dependency-free.
   * For more advanced matching, combine multiple substrings (OR-ed).
   */
  pageHtmlMatches?: string | string[];
  /**
   * The asset is injected only if the page's parsed frontmatter has this key
   * defined (any value, including `false`). Useful when a page opts in via
   * frontmatter (e.g. `math: true`).
   */
  frontmatterHas?: string;
}

/** Where a resolved asset came from. */
interface ResolvedAssetProvider {
  readonly kind: 'plugin' | 'template';
  /** Plugin descriptor name, or the configured package's short name. */
  readonly name: string;
}

/** Metadata shared by copied-file and URL assets after alias normalization. */
interface ResolvedAssetBase {
  readonly type: AssetKind;
  /** Effective injection position. `none` means no page tag is emitted. */
  readonly position: 'head' | 'body' | 'none';
  /** Effective load priority after defaults are applied. */
  readonly priority: number;
  readonly provider: ResolvedAssetProvider;
  readonly attributes?: Readonly<Record<string, string | boolean>>;
  readonly minify?: boolean;
  readonly condition?: Readonly<{
    pageHtmlMatches?: string | readonly string[];
    frontmatterHas?: string;
  }>;
}

/** A local asset declaration handled by DocMD's copy pipeline. */
interface ResolvedFileAsset extends ResolvedAssetBase {
  readonly kind: 'file';
  /** Absolute local source path used by the build. */
  readonly sourcePath: string;
  /**
   * Destination used by the existing copy/render pipeline. Plugin values are
   * expected to be site-relative but are not validated by this API.
   */
  readonly outputPath: string;
}

/** A URL referenced by rendered pages without a corresponding local copy. */
interface ResolvedUrlAsset extends ResolvedAssetBase {
  readonly kind: 'url';
  readonly type: 'css' | 'js';
  readonly url: string;
}

/**
 * Normalized template or plugin asset declared for the current build.
 * Fields not consumed by the current asset pipeline, such as `inline` and
 * `hash`, are not represented. This type does not imply a unique output path
 * or final page-tag order.
 */
export type ResolvedAsset = ResolvedFileAsset | ResolvedUrlAsset;

// ---------------------------------------------------------------------------
// Template System (new in 0.8.7)
// ---------------------------------------------------------------------------

/**
 * Logical template slots a template can override.
 *
 * These match the file names that ship in `@docmd/ui/templates/`. A template
 * that provides, say, only `menubar.ejs` will inherit the rest of the layout
 * from the default templates shipped with `@docmd/ui`.
 *
 * Conventions:
 *   - Files live under `templates/` in the template package.
 *   - Partials live under `templates/partials/`.
 *   - File names match the slot name exactly (e.g. `layout.ejs` for `layout`).
 *
 * Templates MAY also define custom partials and include them from inside their
 * own EJS files; only the slots listed here participate in the default
 * resolution chain.
 *
 * Slots currently with default files in `@docmd/ui`:
 *   layout, 404, toc, navigation, footer, menubar, options-menu,
 *   project-switcher, version-dropdown, language-switcher, banner,
 *   cookie-consent.
 *
 * `no-style` pages are not a template slot — they always use the default
 * `templates/no-style.ejs` and are unaffected by the active template.
 */
export type TemplateSlot =
  | 'layout'
  | '404'
  | 'toc'
  | 'navigation'
  | 'footer'
  | 'menubar'
  | 'options-menu'
  | 'project-switcher'
  | 'version-dropdown'
  | 'language-switcher'
  | 'banner'
  | 'cookie-consent';

/**
 * A single template file override registered by a template plugin.
 *
 * Templates register one entry per file they ship. The resolver merges
 * the entries with the default templates from `@docmd/ui`, falling back
 * to the default for any slot the template does not provide.
 */
export interface TemplateHook {
  /** Logical slot this file overrides. */
  type: TemplateSlot;
  /** Absolute path to the `.ejs` file inside the template package. */
  templatePath: string;
  /**
   * Priority within the same slot. Higher wins. Defaults to 0.
   * Useful if multiple plugins contribute templates for the same slot.
   */
  priority?: number;
  /**
   * Glob patterns (e.g. `"blog/*"`) of page paths where this template
   * applies. Omit or pass `[]` to apply to all pages.
   */
  pages?: string[];
  /**
   * Glob patterns of page paths this template must NOT apply to.
   * Evaluated before `pages`.
   */
  exclude?: string[];
}

/**
 * Asset descriptor for a template's own CSS/JS bundle.
 *
 * Templates ship a single CSS file (and optionally a single JS file). These
 * are loaded after the base `docmd-main.css` and before any user `customCss`
 * so the user can always override a template's styles.
 */
export interface TemplateAssetHook {
  type: 'css' | 'js';
  /** Absolute path to the file inside the template package. */
  path: string;
  /** Load priority. Defaults to 10 for templates. */
  priority?: number;
  /** Head or body injection. Defaults are `head` for css, `body` for js. */
  position?: AssetPosition;
}

/**
 * Context passed to the template resolver. The resolver decides which
 * template file to use for a given slot on a given page.
 */
export interface TemplateResolutionContext {
  /** Slot being resolved. */
  type: TemplateSlot;
  /** Absolute path of the page being rendered (post-build path, e.g. `/guide/intro.html`). */
  pagePath: string;
  /** Page frontmatter (may contain `template` override). */
  frontmatter: Record<string, any>;
  /** Resolved site config. */
  config: any;
  /** Locale id for the page, if any. */
  localeId?: string;
  /** Version id for the page, if any. */
  versionId?: string;
}

/**
 * Result of resolving a template slot.
 *
 * `source === 'default'` means no template plugin claimed the slot and the
 * core `@docmd/ui` default is being used. `source === 'frontmatter'` /
 * `'config'` indicates the override path. `source === 'plugin'` indicates
 * a registered template plugin satisfied the request.
 */
export interface ResolvedTemplate {
  /** Absolute filesystem path to the EJS file to render. */
  templatePath: string;
  /** How the resolution arrived at this template. */
  source: 'default' | 'frontmatter' | 'config' | 'plugin';
  /** Plugin name, when `source === 'plugin'`. */
  pluginName?: string;
  /** Slot that was resolved. */
  type: TemplateSlot;
}