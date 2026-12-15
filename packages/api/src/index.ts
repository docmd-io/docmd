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

// Site configuration: `defineConfig` helper and the config types
export { defineConfig } from './config.js';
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

// Plugin loader & hook registry
export { loadPlugins, hooks, resolvePluginName, resolveTemplateName, getPluginErrors, getPluginLoadErrors, CORE_PLUGINS, isCorePlugin, runPluginDoctorChecks } from './hooks.js';

// Environment-aware .docmd/ project state & progressive indexing store
export {
  ProjectStore,
  getProjectStore,
  detectEnvironment,
  sha256String,
  type EnvironmentInfo,
  type ConfigOwnershipState,
  type ProjectState,
  type FileLedgerEntry,
  type ProgressiveDiffResult,
} from './project-store.js';

// Runtime dependency bootstrap (auto-install pipeline shared by hooks + engines)
export {
  loadRuntimeRegistry,
  detectPackageManager,
  getDocmdVersion,
  isValidRuntimeDepName,
  installRuntimeDep,
  resetInstallState,
  tryLoadAfterInstall,
  shortKey as shortRuntimeDepKey,
  getBuildStatusReporter,
  installPackages,
  manualResolvePackageEntry,
  fetchNpmTagOrVersion,
  fetchLatestNpmVersion,
  resolveNpmInstallVersion,
  preflightEnsureRuntimeDeps,
  type PreflightRequirements,
} from './runtime-deps.js';

// RPC action/event dispatcher
export { createActionDispatcher, markFileWrittenByRpc, wasWrittenByRpc } from './rpc.js';

// Path safety helper — canonical implementation lives in @docmd/utils.
// Re-exported here for backward compatibility with existing plugin imports.
export { safePath, asUserPath } from '@docmd/utils';
export type { UserPath } from '@docmd/utils';

// Source editing tools
export { createSourceTools } from './source.js';

// TUI tools
export { TUI, createLogger } from '@docmd/tui';
export type { ScopedLogger } from '@docmd/tui';

// ─── Centralised URL Utilities ─────────────────────────────────────────────
// Re-exported from @docmd/parser for plugin consumption.
// Plugins MUST use these instead of rolling their own URL logic.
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

// ─── Engine System ─────────────────────────────────────────────────────────
// Re-exported from engine module.
export {
  engineRegistry,
  registerEngine,
  loadEngine,
  resolveEngine,
  isEngineAvailable,
  getAvailableEngines,
  runTask,
  createScopedEngine,
  isDeniedSecretPath,
  discoverFiles,
  readFilesBatch,
  getGitLog,
  buildSearchIndex,
  chunkText,
  chunkTextBatch,
  quantizeVectors,
  cosineSimilarity,
  shutdownEngines,
  type EngineScope,
} from './engine.js';

// Types
export type {
  // Plugin & config system
  PluginDescriptor,
  PluginModule,
  DocConfigShape,
  PluginHooks,
  Capability,
  PageContext,
  PostBuildContext,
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
