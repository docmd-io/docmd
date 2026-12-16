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

// Site configuration: `defineConfig` helper and config types
export { defineConfig } from './config.js';
export { definePlugin, defineTemplate } from './helpers.js';

export type {
  DocmdConfig,
  UserConfig,
  LegacyConfig,
  CustomPaletteConfig,
  BlogConfig,
  Toggle,
  Icon,
  HtmlPolicy,
  Appearance,
  Logo,
  LogoConfig,
  Theme,
  ThemeConfig,
  Layout,
  LayoutConfig,
  CopyWidgets,
  Header,
  Sidebar,
  Footer,
  FooterConfig,
  OptionsMenu,
  Menubar,
  MenubarItem,
  BannerPosition,
  BannerValue,
  Banners,
  Banner,
  BannerConfig,
  EditLink,
  EditLinkConfig,
  NavItem,
  Markdown,
  MarkdownConfig,
  Security,
  SecurityConfig,
  Cookie,
  Versions,
  VersionsConfig,
  Version,
  I18n,
  I18nConfig,
  Locale,
  PluginOptions,
  Plugins,
  Workspace,
  WorkspaceConfig,
  WorkspaceProjectGroup,
  Project,
  WorkspaceProject,
  CloudFeature,
  Cloud,
  Serve,
  ServeConfig,
} from './config.js';

// Path safety helper — canonical implementation lives in @docmd/utils.
export { safePath, asUserPath } from '@docmd/utils';
export type { UserPath } from '@docmd/utils';

// TUI tools
export { TUI, createLogger } from '@docmd/tui';
export type { ScopedLogger } from '@docmd/tui';

// ─── Centralised URL Utilities ─────────────────────────────────────────────
// Re-exported from @docmd/parser for plugin consumption.
export {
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
} from '@docmd/parser';

export type { UrlContext, PageUrls } from '@docmd/parser';

// Public Types & Contracts
export type {
  // Plugin & config system
  PluginDescriptor,
  PluginModule,
  PluginPhase,
  DocConfigShape,
  PluginHooks,
  Capability,
  PageContext,
  PostBuildContext,
  RouteNode,
  RouteGraph,
  WorkspacePostBuildContext,
  // Action/Event system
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
  // Doctor & diagnostic checks
  DoctorCheckResult,
  DoctorCheckStatus,
  DoctorContext,
} from './types.js';
