/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/runtime
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

// TUI helper (already a dependency of @docmd/runtime)
export { TUI, createLogger } from '@docmd/tui';

// Plugin loader & hook registry
export {
  loadPlugins,
  hooks,
  createHookRegistry,
  resolvePluginName,
  resolveTemplateName,
  getPluginErrors,
  getPluginLoadErrors,
  CORE_PLUGINS,
  isCorePlugin,
  runPluginDoctorChecks,
} from './hooks.js';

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

// Runtime dependency bootstrap (auto-install pipeline shared by hooks + engines + live)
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

// Source editing tools
export { createSourceTools } from './source.js';

// Engine System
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
