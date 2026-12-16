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

import fs from 'node:fs';
import path from 'path';
import type { Engine, EngineLoader, EngineResult, EngineTask } from '@docmd/api';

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
import { installRuntimeDep, tryLoadAfterInstall, isValidRuntimeDepName } from './runtime-deps.js';
import { safePath, asUserPath } from '@docmd/utils';

// ---------------------------------------------------------------------------
// Allowed task types — the API layer acts as a security boundary between
// plugins and engines. Plugins may only request tasks in this set.
// Engines themselves are unrestricted and can implement any task type.
// ---------------------------------------------------------------------------

const ALLOWED_TASK_TYPES = new Set([
  'file:discover',
  'file:read',
  'file:readBatch',
  'file:write',
  'file:exists',
  'git:log',
  'git:status',
  'search:index',
  'search:query',
  'search:chunk',
  'search:chunkBatch',
  'search:quantize',
  'search:cosine',
]);

// ---------------------------------------------------------------------------
// Scoped Engine Security Sandbox
// ---------------------------------------------------------------------------

export interface EngineScope {
  /** Root directory that plugins may read/discover within. */
  projectRoot: string;
  /** Output directory that plugins may write to (if allowWrite !== false). */
  outputDir?: string;
  /** Isolated cache directory (e.g. `.docmd/cache/plugins/<name>`) plugins may read/write. */
  cacheDir?: string | null;
  /** Whether `file:write` is permitted (still restricted to outputDir / cacheDir). Default: true. */
  allowWrite?: boolean;
  /** When true, strips raw author email addresses from `git:log` results. */
  redactGitEmails?: boolean;
  /** Optional stricter task allowlist for this scoped instance. */
  allowedTasks?: ReadonlySet<string>;
}

const SECRET_FILE_BASENAMES = new Set([
  '.env',
  '.npmrc',
  '.yarnrc',
  '.yarnrc.yml',
  '.pypirc',
  '.netrc',
  'id_rsa',
  'id_ed25519',
  'id_ecdsa',
  'id_dsa',
]);

const SECRET_FILE_EXTENSIONS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore']);

function matchesDeniedSecretPattern(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/');
  const base = path.posix.basename(normalized).toLowerCase();
  if (SECRET_FILE_BASENAMES.has(base)) return true;
  if (base.startsWith('.env.')) return true;
  if (base.startsWith('id_rsa') || base.startsWith('id_ed25519')) return true;
  const ext = path.posix.extname(base);
  if (SECRET_FILE_EXTENSIONS.has(ext)) return true;
  if (/(?:^|\/)\.git\/(?:config|credentials|hooks(?:\/|$))/.test(normalized)) return true;
  return false;
}

/** True if `filePath` (or its symlink target) targets a sensitive secret/credential file. */
export function isDeniedSecretPath(filePath: string): boolean {
  if (matchesDeniedSecretPattern(filePath)) return true;
  try {
    const real = fs.realpathSync(filePath);
    if (real !== filePath && matchesDeniedSecretPattern(real)) return true;
  } catch {
    // Non-existent path; lexical check above already applied
  }
  return false;
}

/** Verify `target` stays inside at least one of the `allowedRoots` via `safePath`. */
function assertWithinRoots(target: string, allowedRoots: string[], label: string): string {
  if (!target || typeof target !== 'string') {
    throw new Error(`[docmd:engine] ${label}: path is required`);
  }
  if (isDeniedSecretPath(target)) {
    throw new Error(`[docmd:engine] ${label}: access to sensitive file '${path.basename(target)}' is denied`);
  }

  for (const root of allowedRoots) {
    if (!root) continue;
    const absRoot = path.resolve(root);
    const resolved = path.isAbsolute(target) ? path.resolve(target) : path.resolve(absRoot, target);
    const rel = path.relative(absRoot, resolved);
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
      // Double-check containment through canonical safePath
      return safePath(absRoot, asUserPath(rel || '.'));
    }
  }

  throw new Error(`[docmd:engine] ${label}: path '${target}' escapes allowed sandbox roots`);
}

let _cachedJsFallback: Engine | null = null;
async function getJsFallbackEngine(): Promise<Engine> {
  if (!_cachedJsFallback) {
    _cachedJsFallback = await loadEngine('js');
  }
  return _cachedJsFallback;
}

// ---------------------------------------------------------------------------
// Engine Loading
// ---------------------------------------------------------------------------

const _loadedEngines = new Set<Engine>();

function registerLoadedEngine(engine: Engine): Engine {
  _loadedEngines.add(engine);
  return engine;
}

/**
 * Shut down all active engines that support cleanup (e.g. terminating worker processes).
 */
export async function shutdownEngines(): Promise<void> {
  for (const engine of _loadedEngines) {
    if (typeof (engine as any).shutdown === 'function') {
      try {
        await (engine as any).shutdown();
      } catch {
        // ignore
      }
    }
  }
  _loadedEngines.clear();
  _cachedJsFallback = null;
  try {
    const py = await import('@docmd/engine-python').catch(() => null);
    if (py && typeof (py as any).shutdownPythonEngine === 'function') {
      (py as any).shutdownPythonEngine();
    }
  } catch {
    // ignore
  }
}

/**
 * Load an engine by name.
 *
 * Resolution order:
 *   1. Custom loader registered via `registerEngine()`
 *   2. Built-in engines: 'js' (always available), 'rust' (optional, native binary)
 *
 * The Rust engine gracefully falls back to JS if the native binary is not
 * installed, so callers can always specify 'rust' without special-casing.
 */
export async function loadEngine(name: string = 'js'): Promise<Engine> {
  // Custom loader takes priority
  const loader = engineRegistry.get(name);
  if (loader) {
    const engine = await loader();
    if (engine) return registerLoadedEngine(engine);
  }

  if (name === 'js') {
    // JS engine is a hard requirement. Auto-install if it's missing
    // (e.g. user opted out of @docmd/api optionalDependencies at
    // install time), then retry once. There is no JS fallback for a
    // JS engine — call it a fatal loader failure if install also fails.
    try {
      const { createJsEngine } = await import('@docmd/engine-js');
      return registerLoadedEngine(createJsEngine());
    } catch (err) {
      if (!isValidRuntimeDepName('@docmd/engine-js')) throw err;
      const installed = await installRuntimeDep('@docmd/engine-js');
      if (installed) {
        const reloaded = await tryLoadAfterInstall('@docmd/engine-js');
        if (reloaded) {
          const { createJsEngine } = reloaded as any;
          return registerLoadedEngine(createJsEngine());
        }
      }
      throw new Error(
        `[docmd] JS engine unavailable after auto-install: ${(err as Error).message}. ` +
        `Add "@docmd/engine-js" to your package.json dependencies.`,
      );
    }
  }

  if (name === 'rust') {
    // Rust engine is an optional performance accelerator. Try to load
    // it; if the package is missing, auto-install it; if install fails
    // OR the binary isn't usable on this platform, fall back to JS.
    try {
      const { createRustEngine, isRustEngineAvailable } = await import('@docmd/engine-rust');
      if (!isRustEngineAvailable()) {
        console.warn('[docmd] Rust engine not supported on this platform, falling back to JS engine.');
        return loadEngine('js');
      }
      return registerLoadedEngine(createRustEngine());
    } catch (error) {
      if (isValidRuntimeDepName('@docmd/engine-rust')) {
        const installed = await installRuntimeDep('@docmd/engine-rust');
        if (installed) {
          const reloaded = await tryLoadAfterInstall('@docmd/engine-rust');
          if (reloaded) {
            const { createRustEngine, isRustEngineAvailable } = reloaded as any;
            if (isRustEngineAvailable && isRustEngineAvailable()) {
              return registerLoadedEngine(createRustEngine());
            }
          }
        }
      }
      console.warn(`[docmd] Rust engine unavailable (${(error as Error).message}), falling back to JS engine.`);
      return loadEngine('js');
    }
  }

  if (name === 'python') {
    // Python engine is an optional performance accelerator. Try to load
    // it; if the package is missing, auto-install it; if install fails
    // OR Python 3 is not available on this system, fall back to JS.
    try {
      const { createPythonEngine, isPythonEngineAvailable } = await import('@docmd/engine-python');
      if (!isPythonEngineAvailable()) {
        console.warn('[docmd] Python 3 not available on this system, falling back to JS engine.');
        return loadEngine('js');
      }
      return registerLoadedEngine(createPythonEngine());
    } catch (error) {
      if (isValidRuntimeDepName('@docmd/engine-python')) {
        const installed = await installRuntimeDep('@docmd/engine-python');
        if (installed) {
          const reloaded = await tryLoadAfterInstall('@docmd/engine-python');
          if (reloaded) {
            const { createPythonEngine, isPythonEngineAvailable } = reloaded as any;
            if (isPythonEngineAvailable && isPythonEngineAvailable()) {
              return registerLoadedEngine(createPythonEngine());
            }
          }
        }
      }
      console.warn(`[docmd] Python engine unavailable (${(error as Error).message}), falling back to JS engine.`);
      return loadEngine('js');
    }
  }

  throw new Error(`Unknown engine: '${name}'. Available built-in engines: js, rust, python`);
}

/**
 * Check if a named engine is available without loading it.
 */
export async function isEngineAvailable(name: string): Promise<boolean> {
  if (name === 'js') return true;
  if (name === 'rust') {
    try {
      const { isRustEngineAvailable } = await import('@docmd/engine-rust');
      return isRustEngineAvailable();
    } catch {
      return false;
    }
  }
  if (name === 'python') {
    try {
      const { isPythonEngineAvailable } = await import('@docmd/engine-python');
      return isPythonEngineAvailable();
    } catch {
      return false;
    }
  }
  return engineRegistry.has(name);
}

/**
 * Return names of all currently available engines.
 */
export async function getAvailableEngines(): Promise<string[]> {
  const engines: string[] = ['js'];
  if (await isEngineAvailable('rust')) engines.push('rust');
  if (await isEngineAvailable('python')) engines.push('python');
  return engines;
}

// ---------------------------------------------------------------------------
// Security Layer — plugin-facing task runner
//
// Plugins call these helpers rather than calling engine.run() directly.
// The API layer validates the task type against the allowlist before
// forwarding to the engine, preventing plugins from invoking arbitrary tasks.
// ---------------------------------------------------------------------------

/**
 * Run a task on an engine.
 *
 * @param engine  - The engine instance to use.
 * @param type    - Task type (must be in the allowed set).
 * @param payload - Task payload.
 * @param timeout - Optional timeout in ms.
 * @param trusted - Internal flag: bypass the allowlist (used by docmd core only).
 * @throws if the task type is not allowed or the task fails.
 */
export async function runTask<T = any>(
  engine: Engine,
  type: string,
  payload: any,
  timeout?: number,
  trusted = false,
): Promise<T> {
  if (!trusted && !ALLOWED_TASK_TYPES.has(type)) {
    throw new Error(
      `Task type '${type}' is not allowed for plugins. ` +
      `Allowed types: ${[...ALLOWED_TASK_TYPES].join(', ')}`,
    );
  }

  // Capability-aware routing: if the active engine does not support this task type,
  // route transparently to the cached JS fallback engine instead of failing.
  let targetEngine = engine;
  if (
    targetEngine.name !== 'js' &&
    typeof targetEngine.supports === 'function' &&
    !targetEngine.supports(type)
  ) {
    targetEngine = await getJsFallbackEngine();
  }

  let result: EngineResult<T> = await targetEngine.run<T>({ type, payload, timeout });
  if (
    !result.success &&
    targetEngine.name !== 'js' &&
    typeof result.error === 'string' &&
    /unknown task type|not supported/i.test(result.error)
  ) {
    const jsFallback = await getJsFallbackEngine();
    result = await jsFallback.run<T>({ type, payload, timeout });
  }

  if (!result.success) {
    throw new Error(result.error || `Task '${type}' failed`);
  }
  return result.data as T;
}

/**
 * Wrap an Engine in a sandboxed, capability-aware proxy scoped to a project.
 *
 * - Restricts tasks to `ALLOWED_TASK_TYPES` (or a narrower `scope.allowedTasks`).
 * - Confines all read/discover/git paths inside `projectRoot` / `outputDir` / `cacheDir`.
 * - Confines all `file:write` targets strictly inside `outputDir` or `cacheDir`.
 * - Blocks secret/credential files (`.env*`, `.npmrc`, `*.pem`, `*.key`, `.git/credentials`, etc.).
 * - Automatically routes unsupported tasks on accelerated engines to the JS fallback engine.
 */
export function createScopedEngine(engine: Engine, scope: EngineScope): Engine {
  const projectRoot = path.resolve(scope.projectRoot);
  const readRoots = [projectRoot, scope.outputDir, scope.cacheDir].filter(Boolean) as string[];
  const writeRoots = [scope.outputDir, scope.cacheDir].filter(Boolean) as string[];
  const allowedTasks = scope.allowedTasks ?? ALLOWED_TASK_TYPES;
  const allowWrite = scope.allowWrite !== false;

  return {
    name: engine.name,
    version: engine.version,

    supports(taskType: string): boolean {
      if (!allowedTasks.has(taskType)) return false;
      if (typeof engine.supports === 'function') {
        return engine.supports(taskType) || ALLOWED_TASK_TYPES.has(taskType);
      }
      return true;
    },

    async run<T = any>(task: EngineTask): Promise<EngineResult<T>> {
      const start = Date.now();
      const { type, timeout } = task;
      let payload = task.payload ?? {};

      try {
        if (!allowedTasks.has(type)) {
          return {
            success: false,
            error: `Task type '${type}' is not allowed in this scoped engine.`,
            duration: Date.now() - start,
          };
        }

        if (type === 'file:discover') {
          const safeDir = assertWithinRoots(payload.dir, readRoots, 'file:discover');
          payload = { ...payload, dir: safeDir };
        } else if (type === 'file:read' || type === 'file:exists') {
          const safeTarget = assertWithinRoots(payload.path, readRoots, type);
          payload = { ...payload, path: safeTarget };
        } else if (type === 'file:readBatch') {
          const safePaths = ((payload.paths as string[]) || []).map((p) =>
            assertWithinRoots(p, readRoots, 'file:readBatch'),
          );
          payload = { ...payload, paths: safePaths };
        } else if (type === 'file:write') {
          if (!allowWrite || writeRoots.length === 0) {
            return {
              success: false,
              error: `[docmd:engine] file:write is disabled or no writable output/cache root is configured`,
              duration: Date.now() - start,
            };
          }
          const safeDest = assertWithinRoots(payload.path, writeRoots, 'file:write');
          payload = { ...payload, path: safeDest };
        } else if (type === 'git:log') {
          const safePaths = ((payload.filePaths as string[]) || []).map((p) =>
            assertWithinRoots(p, [projectRoot], 'git:log'),
          );
          payload = { ...payload, filePaths: safePaths };
        }

        let targetEngine = engine;
        if (
          targetEngine.name !== 'js' &&
          typeof targetEngine.supports === 'function' &&
          !targetEngine.supports(type)
        ) {
          targetEngine = await getJsFallbackEngine();
        }

        let res = await targetEngine.run<T>({ type, payload, timeout });
        if (
          !res.success &&
          targetEngine.name !== 'js' &&
          typeof res.error === 'string' &&
          /unknown task type|not supported/i.test(res.error)
        ) {
          const jsFallback = await getJsFallbackEngine();
          res = await jsFallback.run<T>({ type, payload, timeout });
        }

        if (res.success && res.data) {
          if (type === 'file:discover' && Array.isArray(res.data)) {
            res = {
              ...res,
              data: (res.data as any[]).filter((entry) => !isDeniedSecretPath(entry?.path || '')) as unknown as T,
            };
          } else if (type === 'git:log' && scope.redactGitEmails && typeof res.data === 'object') {
            const redacted: Record<string, any[]> = {};
            for (const [k, commits] of Object.entries(res.data as Record<string, any[]>)) {
              redacted[k] = (commits || []).map((c) => ({ ...c, email: '' }));
            }
            res = { ...res, data: redacted as unknown as T };
          }
        }

        return res;
      } catch (err) {
        return {
          success: false,
          error: (err as Error).message,
          duration: Date.now() - start,
        };
      }
    },

    shutdown(): void {},
    async destroy(): Promise<void> {},
  };
}

// ---------------------------------------------------------------------------
// Convenience Helpers (plugin-safe, validated against allowlist)
// ---------------------------------------------------------------------------

/**
 * Discover files in a directory tree.
 */
export async function discoverFiles(
  engine: Engine,
  dir: string,
  extensions?: string[],
  exclude?: string[],
): Promise<Array<{ path: string; size: number; mtimeMs: number }>> {
  return runTask(engine, 'file:discover', { dir, extensions, exclude });
}

/**
 * Read multiple files in a single batch operation.
 * Returns a Map from file path to file content.
 */
export async function readFilesBatch(
  engine: Engine,
  paths: string[],
): Promise<Map<string, string>> {
  const result = await runTask<Record<string, string>>(engine, 'file:readBatch', { paths });
  return new Map(Object.entries(result));
}

/**
 * Get git log for one or more files.
 * Returns a Map from file path to array of commit entries.
 */
export async function getGitLog(
  engine: Engine,
  filePaths: string[],
  maxCommits = 6,
): Promise<Map<string, Array<{ hash: string; shortHash: string; author: string; email: string; timestamp: number; message: string }>>> {
  const result = await runTask<Record<string, any[]>>(engine, 'git:log', { filePaths, maxCommits });
  return new Map(Object.entries(result));
}

/**
 * Build a search index from a list of documents.
 * Returns a serialised index string (format depends on the engine).
 */
export async function buildSearchIndex(
  engine: Engine,
  documents: Array<{
    id: string;
    title: string;
    content: string;
    path: string;
    locale?: string;
    version?: string;
  }>,
): Promise<string> {
  return runTask(engine, 'search:index', { documents });
}

/**
 * Resolve an engine for plugins according to preference or availability.
 * If preference is given (e.g. 'rust', 'python', 'js', or an array like ['rust', 'python']),
 * it attempts to load in that order, falling back to 'js'.
 *
 * This allows plugins to easily request accelerated engines without needing
 * to implement their own fallback logic.
 */
export async function resolveEngine(preference?: string | string[]): Promise<Engine> {
  const prefs = Array.isArray(preference) ? preference : (preference ? [preference] : ['rust', 'python', 'js']);
  for (const name of prefs) {
    if (name === 'js') continue;
    try {
      if (await isEngineAvailable(name)) {
        return await loadEngine(name);
      }
    } catch {
      // try next
    }
  }
  return loadEngine('js');
}

/**
 * Chunk markdown text by headings and word boundaries.
 */
export async function chunkText(
  engine: Engine,
  text: string,
  file: string,
  chunkSize = 256,
  chunkOverlap = 32,
): Promise<Array<{ file: string; heading?: string; text: string; range: [number, number] }>> {
  return runTask(engine, 'search:chunk', { text, file, chunkSize, chunkOverlap });
}

/**
 * Chunk multiple markdown documents in a single engine round-trip.
 */
export async function chunkTextBatch(
  engine: Engine,
  documents: Array<{ text: string; file: string }>,
  chunkSize = 256,
  chunkOverlap = 32,
): Promise<Array<{ file: string; heading?: string; text: string; range: [number, number] }>> {
  return runTask(engine, 'search:chunkBatch', { documents, chunkSize, chunkOverlap });
}

/**
 * Quantize float32 vectors to int8.
 */
export async function quantizeVectors(
  engine: Engine,
  vectors: number[][],
  dimensions = 384,
): Promise<{ quantized: number[][]; mins: number[]; ranges: number[] }> {
  return runTask(engine, 'search:quantize', { vectors, dimensions });
}

/**
 * Compute cosine similarity between a query vector and corpus vectors.
 */
export async function cosineSimilarity(
  engine: Engine,
  query: number[],
  vectors: number[][],
  topK = 10,
): Promise<Array<{ index: number; score: number }>> {
  return runTask(engine, 'search:cosine', { query, vectors, topK });
}