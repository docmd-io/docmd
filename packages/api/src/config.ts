/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

/**
 * Public types for docmd configuration (docmd.config.ts / .js / .mjs).
 *
 * Source of truth is `normalizeConfig()` in packages/core/src/utils/config-schema.ts.
 * When a key is added, renamed or deprecated there, update it here too.
 */

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Keeps editor autocomplete for the known values while still accepting any string. */
type OpenString<Known extends string> = Known | (string & {});

/** `true`/`false`, or an object with `enabled`. */
export type Toggle = boolean | { /** @default true */ enabled?: boolean };

/** Lucide icon name in kebab-case, e.g. `"git-branch"`. */
export type Icon = string;

/** How raw HTML in Markdown is handled: rendered, escaped as text, or removed. */
export type HtmlPolicy = 'allow' | 'escape' | 'strip';

export type Appearance = 'system' | 'light' | 'dark';

// ---------------------------------------------------------------------------
// Root config
// ---------------------------------------------------------------------------

export interface DocmdConfig extends LegacyConfig {
  /** Optional JSON Schema URI for editor validation in `docmd.config.json`. */
  $schema?: string;
  /**
   * Site title shown in headers and browser tabs. Required unless this is a workspace root config.
   * @default "Documentation"
   */
  title?: string;
  /**
   * Canonical site URL. Used for SEO, sitemap and OpenGraph. A path segment
   * (e.g. `https://example.com/docs`) also sets `base` when `base` is not given.
   */
  url?: string;
  /**
   * Directory containing the Markdown source files.
   * @default "docs"
   */
  src?: string;
  /**
   * Directory the built site is written to. Overridden by `DOCMD_PROJECT_OUT`.
   * In a workspace, set this at the root only.
   * @default "site"
   */
  out?: string;
  /**
   * URL path prefix when hosted in a subfolder, e.g. `"/docs/"`. Slashes are added automatically.
   * @default "/"
   */
  base?: string;
  /** Gitignore-style globs to exclude from the build, MCP tools and link validation. */
  exclude?: string | string[];
  /** Temporary build cache directory. Defaults to an isolated system temp folder. */
  tmp?: string;
  /**
   * Processing engine. `"rust"` needs `@docmd/engine-rust`, `"python"` needs `@docmd/engine-python`.
   * @default "js"
   */
  engine?: 'js' | 'rust' | 'python';
  /** Per-engine options. Setting `rust` or `python` makes `docmd doctor` check that engine. */
  engines?: { js?: unknown; rust?: unknown; python?: unknown };
  /**
   * Strict mode for CI. Also `--strict` or `DOCMD_STRICT=true`.
   * @default false
   */
  strict?: boolean;
  /**
   * Minify compiled HTML, CSS and JS.
   * @default true
   */
  minify?: boolean;
  /**
   * Use the first `# H1` as the page title when frontmatter `title` is missing.
   * @default true
   */
  autoTitleFromH1?: boolean;
  /**
   * Generate the sidebar from the file tree when no `navigation` is given.
   * @default true
   */
  autoNav?: boolean;
  /**
   * Files or folders copied as-is to the output root. Auto-detects `public/` when omitted.
   * `false` disables it.
   */
  static?: false | string | string[];
  /**
   * Variables for `{{ name }}` interpolation in Markdown and config fields,
   * or a path to a JSON/JS file that exports them.
   */
  variables?: Record<string, unknown> | string;

  /** Site logo. A string uses the same image for light and dark mode. */
  logo?: string | Logo;
  /** Path to the favicon, e.g. `"/assets/favicon.svg"`. */
  favicon?: string;
  /**
   * Active UI template (`"default"`, `"classic"`, `"summer"`, or any `@docmd/template-*` package).
   * @default "default"
   */
  template?: OpenString<'default' | 'classic' | 'summer'>;
  theme?: Theme;
  /** Per-section template overrides keyed by glob, e.g. `{ "blog/*": "template-blog" }`. */
  templates?: Record<string, string>;
  /** Blog & editorial articles settings (RSS feed, rail limit, share rail, chronological pagination). */
  blog?: BlogConfig;
  layout?: Layout;
  /** Sidebar navigation tree. */
  navigation?: NavItem[];
  markdown?: Markdown;
  security?: Security;
  /** Cookie consent banner. `true` enables it with defaults. Omit to disable. */
  cookie?: boolean | Cookie;
  versions?: Versions;
  i18n?: I18n;
  /** Map of old path to new path. Each old path gets a meta-refresh redirect page. */
  redirects?: Record<string, string>;
  /** 404 page text. Falls back to translated defaults. */
  notFound?: { title?: string; content?: string };
  plugins?: Plugins;
  workspace?: Workspace;
  cloud?: Cloud;
  serve?: Serve;

  /** Top menubar. Same as `layout.menubar`, which takes precedence. */
  menubar?: MenubarItem[] | Menubar;
  /** Same as `layout.header`, which takes precedence. */
  header?: Header;
  /** Same as `layout.optionsMenu`, which takes precedence. */
  optionsMenu?: OptionsMenu;
}

/** Alias matching the name used in the docs and in `docmd migrate` output. */
export type UserConfig = DocmdConfig;

/**
 * Identity helper that gives `docmd.config.ts` / `.js` autocomplete and type checking.
 *
 * @example
 * import { defineConfig } from "@docmd/core";
 *
 * export default defineConfig({
 *   title: "My Docs",
 *   src: "docs",
 * });
 */
export function defineConfig(config: DocmdConfig): DocmdConfig {
  return config;
}

/**
 * Keys still accepted for backward compatibility. `normalizeConfig()` maps
 * each one to its modern location.
 */
export interface LegacyConfig {
  /** @deprecated Use `title`. */
  siteTitle?: string;
  /** @deprecated Use `url`. */
  siteUrl?: string;
  /** @deprecated Use `src`. */
  srcDir?: string;
  /** @deprecated Use `out`. */
  outputDir?: string;
  /** @deprecated Use `theme.customCss`. */
  customCss?: string[];
  /** @deprecated Use `theme.customJs`. */
  customJs?: string[];
  /** @deprecated Use `security.html`. */
  htmlPolicy?: HtmlPolicy;
  /** @deprecated Use `layout.focusMode`. */
  focusMode?: Toggle;
  /** @deprecated Use `layout.print`. */
  print?: Toggle;
  /** @deprecated Use `layout.copyCode`. */
  copyCode?: boolean;
  /** @deprecated Use `layout.pageNavigation`. */
  pageNavigation?: boolean;
  /** @deprecated Use `layout.titleSeparator`. */
  titleSeparator?: string;
  /** @deprecated Use `layout.titleAppend`. */
  titleAppend?: boolean;
  /** @deprecated Use `layout.sidebar`. */
  sidebar?: Sidebar;
  /** @deprecated Use `layout.footer`. A string sets the footer content. */
  footer?: string | Footer;
  /** @deprecated Legacy edit-link settings. */
  editLink?: EditLink;
  /** @deprecated Use `optionsMenu.components.search`. */
  search?: boolean;
  /** @deprecated Use `optionsMenu.components.sponsor`. */
  sponsor?: string | { enabled?: boolean; link?: string };
  /** @deprecated Accepted at the root but has no effect. Use `layout.copyWidgets`. */
  copyWidgets?: CopyWidgets;
  /** @deprecated Use `workspace.projects`. */
  projects?: Array<Project | WorkspaceProjectGroup>;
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

export interface BlogConfig {
  /**
   * Enable or disable blog features globally.
   * @default true
   */
  enabled?: boolean;
  /** Blog title used in RSS feed metadata. */
  title?: string;
  /** Blog description used in RSS feed metadata. */
  description?: string;
  /**
   * Blog base path relative to site root.
   * @default "/blog"
   */
  path?: string;
  /**
   * Auto-generate RSS 2.0 feed at `<path>/feed.xml` when articles exist.
   * @default true
   */
  rss?: boolean;
  /**
   * Show the RSS pill alongside llms.txt / OKF / Sitemap in the footer.
   * @default true
   */
  rssInFooter?: boolean;
  /**
   * Maximum recent posts rendered in the left article rail.
   * @default 12
   */
  railLimit?: number;
  /**
   * Show sticky social share buttons on `layout: article` pages by default.
   * @default true
   */
  share?: boolean;
  /**
   * Show chronological Newer/Older post navigation at article footer by default.
   * @default true
   */
  pageNavigation?: boolean;
  /**
   * Show left recent-posts rail on `layout: article` pages by default.
   * @default true
   */
  articleList?: boolean;
}

// ---------------------------------------------------------------------------
// Branding and theme
// ---------------------------------------------------------------------------

export interface Logo {
  /** Logo used in light mode. */
  light?: string;
  /** Logo used in dark mode. */
  dark?: string;
  /**
   * Link target when the logo is clicked.
   * @default "/"
   */
  href?: string;
  /** Alt text. Defaults to the site title. */
  alt?: string;
  /** CSS height, e.g. `"32px"`. */
  height?: string;
}

export interface Theme {
  /**
   * Built-in template-scoped colour palette or custom palette token overrides.
   * @default "default"
   */
  palette?: OpenString<'default' | 'ocean' | 'forest' | 'amber' | 'rose' | 'slate' | 'sky' | 'ruby' | 'retro'> | CustomPaletteConfig;
  /**
   * Built-in typography preset.
   * @default "default"
   */
  font?: OpenString<'default' | 'editorial' | 'geometric' | 'mono'>;
  /**
   * Built-in colour scheme. Any other value is treated as a template name.
   * @default "default"
   */
  name?: OpenString<'default' | 'sky' | 'ruby' | 'retro' | 'none'>;
  /** @deprecated Prefer top-level `template`. Template package, e.g. `"summer"`. */
  template?: string;
  /**
   * Initial light/dark mode.
   * @default "system"
   */
  appearance?: Appearance;
  /**
   * Syntax highlighting for code blocks.
   * @default true
   */
  codeHighlight?: boolean;
  /** Extra stylesheets to load. */
  customCss?: string[];
  /** Extra scripts to load. */
  customJs?: string[];
  /** @deprecated Use `layout.copyWidgets`. */
  copyWidgets?: CopyWidgets;
  /** @deprecated Use `theme.appearance`. */
  defaultMode?: Appearance;
  /** @deprecated Use `optionsMenu.components.themeSwitch`. */
  enableModeToggle?: boolean;
  /** @deprecated Use `optionsMenu.position`. */
  positionMode?: 'top' | 'bottom';
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export interface Layout {
  /**
   * Single-page-app navigation between pages.
   * @default true
   */
  spa?: boolean;
  /**
   * Smooth page view transitions (cross-fade). Set to `false` for instant zero-animation swaps.
   * @default true
   */
  transitions?: boolean;
  /**
   * Breadcrumbs above the page header.
   * @default true
   */
  breadcrumbs?: boolean;
  /**
   * Separator between page title and site title in `<title>`.
   * @default "-"
   */
  titleSeparator?: string;
  /**
   * Append the site title to page titles.
   * @default true
   */
  titleAppend?: boolean;
  /**
   * Distraction-free reading mode (Alt+F).
   * @default false
   */
  focusMode?: Toggle;
  /**
   * Print button in the article action row.
   * @default false
   */
  print?: Toggle;
  /**
   * Copy button on code blocks.
   * @default true
   */
  copyCode?: boolean;
  /**
   * Previous/next links at the bottom of pages.
   * @default true
   */
  pageNavigation?: boolean;
  copyWidgets?: CopyWidgets;
  header?: Header;
  sidebar?: Sidebar;
  footer?: Footer;
  optionsMenu?: OptionsMenu;
  /** Top menubar. An array is shorthand for `{ left: [...] }`. */
  menubar?: MenubarItem[] | Menubar;
  /** Single banner (top position unless `position` is set). A string is the banner content. */
  banner?: BannerValue;
  banners?: Banners;
  /** @deprecated Legacy edit-link settings. */
  editLink?: EditLink;
}

/** Copy Markdown / Copy Context buttons above the article. */
export interface CopyWidgets {
  /** @default true */
  enabled?: boolean;
  /**
   * Show the Copy Markdown button.
   * @default true
   */
  raw?: boolean;
  /**
   * Show the Copy Context button.
   * @default true
   */
  context?: boolean;
  /**
   * Show the Ask AI share dropdown.
   * @default true
   */
  aiShare?: boolean;
  /** @deprecated Use `layout.print`. */
  print?: boolean;
}

export interface Header {
  /** @default true */
  enabled?: boolean;
}

export interface Sidebar {
  /** @default true */
  enabled?: boolean;
  /** @default true */
  collapsible?: boolean;
  /** @default false */
  defaultCollapsed?: boolean;
  /** @default "left" */
  position?: string;
}

export interface Footer {
  /** @default "minimal" */
  style?: 'minimal' | 'complete';
  /** Copyright line. Supports variables, e.g. `"© {{ docmd.buildYear }} Acme"`. */
  copyright?: string;
  content?: string | null;
  description?: string;
  /**
   * Show "Built with docmd".
   * @default true
   */
  branding?: boolean;
  columns?: { title?: string; links?: MenubarItem[] }[];
}

/** Search, theme switch, focus mode and sponsor controls. */
export interface OptionsMenu {
  /**
   * Falls back to `sidebar-top` when the target container is disabled.
   * @default "header"
   */
  position?: 'header' | 'menubar' | 'sidebar-top' | 'sidebar-bottom';
  components?: {
    /** @default true */
    search?: boolean;
    /** @default true */
    themeSwitch?: boolean;
    focusMode?: boolean;
    /** Sponsor URL. */
    sponsor?: string | null;
  };
}

export interface Menubar {
  /** @default true */
  enabled?: boolean;
  /** @default "top" */
  position?: 'top' | 'header';
  left?: MenubarItem[];
  right?: MenubarItem[];
}

export interface MenubarItem {
  /** Omit for a normal link. */
  type?: 'link' | 'title' | 'dropdown';
  text?: string;
  url?: string;
  /** Alias for `text`. */
  title?: string;
  /** Alias for `url`. */
  path?: string;
  icon?: Icon;
  /** Open in a new tab. */
  external?: boolean;
  /** Dropdown entries (`type: "dropdown"`). */
  items?: MenubarItem[];
}

// ---------------------------------------------------------------------------
// Banners
// ---------------------------------------------------------------------------

export type BannerPosition = 'top' | 'sidebar-top' | 'sidebar-bottom' | 'toc-top' | 'toc-bottom';

/** A banner object, its Markdown content as a string, or `null` to clear an inherited one. */
export type BannerValue = Banner | string | null;

/** Banners by position. An array of banners with `position` is also accepted. */
export type Banners = { [P in BannerPosition]?: BannerValue } | Banner[];

export interface Banner {
  /** Inline Markdown. */
  content?: string;
  /** Raw HTML. Takes precedence over `content`. */
  html?: string;
  /**
   * Style variant. Other values become a `.docmd-banner--<type>` CSS class.
   * @default "info"
   */
  type?: OpenString<'info' | 'success' | 'warning' | 'danger' | 'announcement'>;
  position?: BannerPosition;
  /** Defaults to `true` for `top`, `false` for card positions. */
  dismissible?: boolean;
  /** Alias for `dismissible`. */
  dismissable?: boolean;
  /** Alias for `dismissible`. */
  closable?: boolean;
  link?: string | { url: string; text?: string };
  icon?: Icon;
  /** Card image. Ignored for the `top` position. */
  image?: string;
  alt?: string;
}

export interface EditLink {
  /** @default true */
  enabled?: boolean;
  baseUrl?: string;
  /** Alias for `baseUrl`. */
  url?: string;
  text?: string;
}

// ---------------------------------------------------------------------------
// Navigation and content
// ---------------------------------------------------------------------------

/** Unified status, release, or HTTP method tag (e.g. `"beta"`, `"NEW"`, `"GET"`, or `{ text, color }`). */
export type ItemTag = string | { text: string; color?: string };
/** Alias for `ItemTag`. */
export type ItemBadge = ItemTag;

export interface NavItem {
  /** Label in the sidebar. */
  title: string;
  /** Route, starting with `/`. Omit for a non-clickable group header. */
  path?: string;
  icon?: Icon;
  children?: NavItem[];
  collapsible?: boolean;
  /** Start collapsed when `collapsible` is enabled. */
  collapsed?: boolean;
  /** Optional status or HTTP method tag (e.g. `"GET"`, `"POST"`, `"beta"`, or `{ text, color }`). */
  tag?: ItemTag;
  /** Alias for `tag`. */
  badge?: ItemTag;
  /** Open in a new tab. */
  external?: boolean;
}

export interface Markdown {
  /**
   * Heading anchor ID strategy.
   * @default "nested"
   */
  headingIds?: 'nested' | 'github';
  /** @default true */
  breaks?: boolean;
  /** @default true */
  linkify?: boolean;
  /** @default true */
  typographer?: boolean;
  /** @default "https" */
  linkifyDefaultScheme?: 'https' | 'http';
}

export interface Security {
  /** @default "allow" */
  html?: HtmlPolicy;
  /** @deprecated Use `security.html`. */
  htmlPolicy?: HtmlPolicy;
  strictLinkSanitizing?: boolean;
  allowedIframeHosts?: string[];
  /** Explicit environment variable names allowed in `{{ env.* }}` template interpolation. */
  allowEnv?: string[];
}

export interface Cookie {
  /** @default true */
  enabled?: boolean;
  message?: string;
  acceptText?: string;
  declineText?: string;
  policyUrl?: string;
  /** @default "bottom" */
  position?: 'bottom' | 'bottom-left' | 'bottom-right' | 'center';
  /** @default true */
  dismissible?: boolean;
  /** Alias for `dismissible`. */
  dismissable?: boolean;
  /** Alias for `dismissible`. */
  closable?: boolean;
  /** @default 180 */
  expiryDays?: number;
}

// ---------------------------------------------------------------------------
// Versions and i18n
// ---------------------------------------------------------------------------

export interface Versions {
  /** Version id built at the site root. Defaults to the first entry. */
  current?: string;
  /**
   * Where the version switcher appears. Templates may support more (e.g. `"header"` in summer).
   * @default "sidebar-top"
   */
  position?: OpenString<'sidebar-top' | 'sidebar-bottom'>;
  all?: Version[];
  /** Alias for `all`. */
  list?: Version[];
}

export interface Version {
  /** URL-friendly id, e.g. `"v1"`. */
  id: string;
  /** Source folder. Defaults to `docs-<id>`. */
  dir?: string;
  label?: string;
  /** Optional release status tag shown in the version switcher (e.g. `"beta"`, `"LTS"`, or `{ text, color }`). */
  tag?: ItemTag;
  /** Alias for `tag`. */
  badge?: ItemTag;
  navigation?: NavItem[];
  banner?: BannerValue;
  banners?: Banners;
  layout?: Layout;
}

export interface I18n {
  /** Locale id rendered at `/`. Defaults to the first locale. */
  default?: string;
  /** @default "options-menu" */
  position?: 'options-menu' | 'sidebar-top' | 'sidebar-bottom';
  /**
   * Generate locale pages from one source via `data-i18n` replacement (noStyle pages).
   * @default false
   */
  stringMode?: boolean;
  /**
   * Swap strings client-side without changing URL.
   * @default false
   */
  inPlace?: boolean;
  locales?: [Locale, ...Locale[]];
}

export interface Locale {
  /** Folder name and URL prefix, e.g. `"en"`, `"fr-ca"`. */
  id: string;
  label?: string;
  /** Optional status tag shown in the language switcher (e.g. `"beta"`, `"WIP"`, or `{ text, color }`). */
  tag?: ItemTag;
  /** Alias for `tag`. */
  badge?: ItemTag;
  /** Defaults to `rtl` for ar, he, fa, ur, dv, ps, yi. */
  dir?: 'ltr' | 'rtl';
  /** UI string overrides. */
  translations?: Record<string, string>;
  banner?: BannerValue;
  banners?: Banners;
  layout?: Layout;
}

// ---------------------------------------------------------------------------
// Plugins
// ---------------------------------------------------------------------------

/** `{}` or `true` enables with defaults; `false` disables a default plugin. */
export type PluginOptions = boolean | Record<string, unknown>;

/** Plugin configuration keyed by plugin name. Third-party plugins use their own key. */
export interface Plugins {
  search?: PluginOptions;
  ai?: PluginOptions;
  seo?: PluginOptions;
  sitemap?: PluginOptions;
  analytics?: PluginOptions;
  llms?: PluginOptions;
  okf?: PluginOptions;
  mermaid?: PluginOptions;
  openapi?: PluginOptions;
  git?: PluginOptions;
  iconify?: PluginOptions;
  math?: PluginOptions;
  pwa?: PluginOptions;
  threads?: PluginOptions;
  [plugin: string]: PluginOptions | undefined;
}

// ---------------------------------------------------------------------------
// Workspace, cloud, serve
// ---------------------------------------------------------------------------

export interface Workspace {
  /** Optional workspace display name. */
  name?: string;
  /** Shared assets folder copied across projects. */
  assets?: string;
  projects: Array<Project | WorkspaceProjectGroup>;
  switcher?: {
    enabled?: boolean;
    /** @default "sidebar-top" */
    position?: 'sidebar-top' | 'sidebar-bottom' | 'options-menu' | 'header';
    /** Show each project's URL path/prefix beside its title in the switcher dropdown. @default false */
    showPath?: boolean;
  };
}

export interface WorkspaceProjectGroup {
  /** Group heading shown in the project switcher dropdown. */
  group: string;
  /** Projects belonging to this group. */
  items: Project[];
}

export interface Project {
  /** URL prefix. Exactly one project must use `/`. */
  prefix: string;
  /** Project folder. */
  src: string;
  /** Name in the project switcher. */
  title?: string;
  /** Optional icon shown next to the project name in the switcher. */
  icon?: Icon;
  /** Optional status tag shown in the project switcher (e.g. `"beta"`, `"NEW"`, or `{ text, color }`). */
  tag?: ItemTag;
  /** Alias for `tag`. */
  badge?: ItemTag;
  /** Hide project from the switcher dropdown while still building it. */
  hidden?: boolean;
  /** Optional flat group heading when not using `WorkspaceProjectGroup`. */
  group?: string;
}

export type CloudFeature = boolean | { /** @default true */ enabled?: boolean };

export interface Cloud {
  projectId?: string;
  /** @deprecated Use `cloud.projectId`. */
  siteId?: string;
  assistant?: CloudFeature;
  search?: CloudFeature;
  hosting?: CloudFeature;
}

/** Settings for `docmd serve`. CLI flags and `DOCMD_HOST` / `PORT` take precedence. */
export interface Serve {
  /** @default "127.0.0.1" */
  host?: string;
  /** @default 3000 */
  port?: number | string;
  /** Plugin actions over WebSocket. */
  actions?: {
    /** @default false */
    enabled?: boolean;
    /** Allowed origins, e.g. `https://docs.example.com`. Required when enabled. */
    origins?: string[];
    /** Header a trusted reverse proxy sets to the authenticated user. */
    identityHeader?: string | null;
  };
  /** MCP over HTTP at `POST /mcp`. */
  mcp?: {
    /** @default false */
    enabled?: boolean;
    origins?: string[];
  };
}

// ---------------------------------------------------------------------------
// Config type aliases (backward compatibility with *Config naming)
// ---------------------------------------------------------------------------

export type LogoConfig = Logo;
export type ThemeConfig = Theme;
export type LayoutConfig = Layout;
export type FooterConfig = Footer;
export type BannerConfig = Banner;
export type EditLinkConfig = EditLink;
export type MarkdownConfig = Markdown;
export type SecurityConfig = Security;
export type VersionsConfig = Versions;
export type I18nConfig = I18n;
export type WorkspaceConfig = Workspace;
export type WorkspaceProject = Project;
export type ServeConfig = Serve;
