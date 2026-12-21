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
 * Workspace Handler.
 *
 * Enables a single docmd instance to build multiple independent
 * documentation projects under one domain.
 *
 * Root config:
 *   workspace: {
 *     projects: [
 *       { prefix: '/',       src: 'docmd-main' },
 *       { prefix: '/search', src: 'docmd-search' }
 *     ]
 *   }
 *
 * Each project folder has its own docmd.config.json with its own
 * title, versions, i18n, plugins, navigation, etc.
 *
 * Output merges into a single site/ directory:
 *   site/                     ← root project
 *   site/search/              ← prefixed project
 *
 * Assets:
 *   - Root-level assets/ are shared across all projects
 *   - Each project can have its own assets/ that override shared ones
 */

import path from 'path';
import { fsUtils as fs, FileSignatureTracker, parseJsonc } from '@docmd/utils';
import nativeFs from 'fs';
import { TUI } from '@docmd/tui';
import { loadConfig } from '../utils/config-loader.js';
import { buildSite } from '../commands/build.js';
import { copyStaticAssets } from './assets.js';
import { classifyConfigChange } from './build-cache.js';
import { createOriginVerify } from '../utils/ws-origin-guard.js';
import { preflightEnsureRuntimeDeps, type PreflightRequirements } from '@docmd/runtime';

/* ── Types ─────────────────────────────────────────────────── */

export interface ProjectEntry {
  /** URL prefix. '/' for root, '/search' for subpath. */
  prefix: string;
  /** Source directory relative to CWD (contains the project's docmd.config.js). */
  src: string;
  /** Optional: Display title for the project switcher. */
  title?: string;
  /** Optional: Status tag shown in the project switcher (e.g. `"beta"`, `"NEW"`, or `{ text, color }`). */
  tag?: string | { text: string; color?: string };
  /** Alias for `tag`. */
  badge?: string | { text: string; color?: string };
  /** Internal / optional group label propagated from a ProjectGroupEntry. */
  group?: string;
  /** Optional: Build the project normally without listing it in the switcher (unless currently active). */
  hidden?: boolean;
}

export interface ProjectGroupEntry {
  /** Group heading label defined once for all items in this section. */
  group: string;
  /** Projects belonging to this group. */
  items?: ProjectEntry[];
  /** Alias for `items`. */
  projects?: ProjectEntry[];
}

export type WorkspaceProjectsInput =
  | Array<ProjectEntry | ProjectGroupEntry>
  | Record<string, ProjectEntry[]>;

export interface WorkspaceConfig {
  /** Normalized project list (raw config may supply a `{ "Group": [...] }` map or flat array). */
  projects: ProjectEntry[];
  /** Project switcher configuration. */
  switcher?: {
    enabled?: boolean;
    position?: 'sidebar-top' | 'sidebar-bottom' | 'options-menu' | 'header';
    /** Show each project's URL path/prefix next to its name in the switcher dropdown. Default: false */
    showPath?: boolean;
  };
}

export interface WorkspaceRootConfig {
  /** The workspace configuration. */
  workspace?: WorkspaceConfig;
  /** Legacy projects array (deprecated, maps to workspace.projects). */
  projects?: ProjectEntry[];
  /** Shared output directory. Default: 'site' */
  out?: string;
  /** Internal: Absolute path to the config file itself. Used for hot-reloading. */
  _resolvedPath?: string;
  /** Internal: Any other root keys act as global defaults. */
  [key: string]: any;
}

/* ── Detection ─────────────────────────────────────────────── */

function isValidProjectEntry(p: any): p is ProjectEntry {
  return Boolean(p && typeof p === 'object' && typeof p.prefix === 'string' && typeof p.src === 'string');
}

function isValidProjectGroup(g: any): g is ProjectGroupEntry {
  if (!g || typeof g !== 'object' || typeof g.group !== 'string') return false;
  const list = Array.isArray(g.items) ? g.items : (Array.isArray(g.projects) ? g.projects : null);
  return Boolean(list && list.length > 0 && list.every(isValidProjectEntry));
}

function isValidProjectMap(raw: any): raw is Record<string, ProjectEntry[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length === 0) return false;
  return entries.every(([group, list]) =>
    typeof group === 'string' && group.trim().length > 0 && Array.isArray(list) && list.length > 0 && list.every(isValidProjectEntry)
  );
}

/**
 * Flatten a `workspace.projects` declaration into a single ordered ProjectEntry list
 * with each entry carrying its parent `group` name.
 *
 * Accepts:
 *   1. Grouped object map (recommended): `{ "Core": [...], "Libraries": [...] }`
 *   2. Flat array: `[{ prefix, src, title }]`
 *   3. Grouped array blocks: `[{ group: "Core", items: [...] }]`
 */
export function flattenWorkspaceProjects(raw: any): ProjectEntry[] {
  const result: ProjectEntry[] = [];
  if (isValidProjectMap(raw)) {
    for (const [group, list] of Object.entries(raw)) {
      for (const item of list) {
        result.push({ ...item, group });
      }
    }
    return result;
  }
  if (!Array.isArray(raw)) return result;
  for (const entry of raw) {
    if (isValidProjectGroup(entry)) {
      const list = Array.isArray(entry.items) ? entry.items : entry.projects!;
      for (const item of list) {
        result.push({ ...item, group: entry.group });
      }
    } else if (isValidProjectEntry(entry)) {
      result.push({ ...entry });
    }
  }
  return result;
}

/**
 * Check if a raw config object is a workspace config.
 */
export function isWorkspace(rawConfig: any): rawConfig is WorkspaceRootConfig {
  if (!rawConfig) return false;

  // New 'workspace' schema (grouped object map, flat array, or { group, items } array)
  if (rawConfig.workspace && rawConfig.workspace.projects) {
    const p = rawConfig.workspace.projects;
    if (isValidProjectMap(p)) return true;
    if (Array.isArray(p) && p.length > 0) {
      return p.every((entry: any) => isValidProjectEntry(entry) || isValidProjectGroup(entry));
    }
  }

  // Legacy 'projects' schema (for backward compatibility)
  if (rawConfig.projects) {
    const p = rawConfig.projects;
    if (isValidProjectMap(p)) return true;
    if (Array.isArray(p) && p.length > 0) {
      return p.every((entry: any) => isValidProjectEntry(entry) || isValidProjectGroup(entry));
    }
  }

  return false;
}

/**
 * Load the raw config file without normalization to check for workspace settings.
 */
export async function detectWorkspace(configPathOption: string): Promise<WorkspaceRootConfig | null> {
  const CWD = process.cwd();
  let absolutePath = path.resolve(CWD, configPathOption);

  if (configPathOption === 'docmd.config.js') {
    const candidates = [
      'docmd.config.jsonc',
      'docmd.config.json',
      'docmd.config.ts',
      'docmd.config.js',
      'docmd.config.mjs',
      'config.js'
    ];
    let found = false;
    for (const c of candidates) {
      const p = path.resolve(CWD, c);
      if (nativeFs.existsSync(p)) {
        absolutePath = p;
        found = true;
        break;
      }
    }
    if (!found) return null;
  } else if (!nativeFs.existsSync(absolutePath)) {
    return null;
  }

  try {
    let rawConfig: any;

    if (absolutePath.endsWith('.json') || absolutePath.endsWith('.jsonc')) {
      rawConfig = parseJsonc(nativeFs.readFileSync(absolutePath, 'utf-8'));
    } else {
      // Polyfill defineConfig
      (global as any).defineConfig = (config: any) => config;

      const ts = Date.now();
      const ext = path.extname(absolutePath);
      const tempPath = absolutePath.replace(new RegExp(`\\${ext}$`), `-${ts}${ext}`);
      nativeFs.copyFileSync(absolutePath, tempPath);

      const { pathToFileURL } = await import('url');
      const configUrl = pathToFileURL(tempPath).href;
      const rawModule = await import(configUrl);
      rawConfig = rawModule.default || rawModule;

      nativeFs.unlinkSync(tempPath);
      delete (global as any).defineConfig;
    }

    if (isWorkspace(rawConfig)) {
      rawConfig._resolvedPath = absolutePath;

      // Internal normalization: map legacy 'projects' to 'workspace.projects'
      // and flatten grouped `{ group, items }` entries cleanly.
      if (!rawConfig.workspace && rawConfig.projects) {
        rawConfig.workspace = {
          projects: flattenWorkspaceProjects(rawConfig.projects),
          switcher: { enabled: true, position: 'sidebar-top', showPath: false }
        };
      } else if (rawConfig.workspace) {
        rawConfig.workspace.projects = flattenWorkspaceProjects(rawConfig.workspace.projects || []);
        // Ensure default switcher settings
        rawConfig.workspace.switcher = {
          enabled: true,
          position: 'sidebar-top',
          showPath: false,
          ...rawConfig.workspace.switcher
        };
      }

      // Return workspace config only if it has workspace settings
      // This prevents false positives when a config has a 'workspace' field but no projects
      if (rawConfig.workspace && rawConfig.workspace.projects) {
        return rawConfig as WorkspaceRootConfig;
      }

      return null;
    }
    return null;
  } catch {
    delete (global as any).defineConfig;
    return null;
  }
}

/* ── Validation ────────────────────────────────────────────── */

function validateProjects(projects: ProjectEntry[]): void {
  const prefixes = new Set<string>();
  let hasRoot = false;

  for (const project of projects) {
    // Normalize prefix
    const prefix = project.prefix === '/' ? '/' : project.prefix.replace(/\/$/, '');

    if (prefixes.has(prefix)) {
      throw new Error(`Duplicate project prefix: "${prefix}"`);
    }
    prefixes.add(prefix);

    if (prefix === '/') hasRoot = true;

    // Verify source directory exists
    const srcPath = path.resolve(process.cwd(), project.src);
    if (!nativeFs.existsSync(srcPath)) {
      throw new Error(`Project source directory not found: ${project.src}`);
    }
  }

  if (!hasRoot) {
    throw new Error(
      'Workspace configuration must include a root project with prefix "/".\n' +
      'Each workspace needs one project that owns the site root, with the others mounted under their own prefixes.\n' +
      'Example:\n' +
      '  {\n' +
      '    "workspace": {\n' +
      '      "projects": [\n' +
      '        { "name": "main", "src": "./docs",     "prefix": "/" },\n' +
      '        { "name": "api",  "src": "./api-docs", "prefix": "/api/" }\n' +
      '      ]\n' +
      '    }\n' +
      '  }\n' +
      'See https://docs.docmd.io/configuration/workspaces/ for the full layout guide.'
    );
  }

  // Check for potential conflicts
  const rootProject = projects.find(p => p.prefix === '/');
  if (rootProject) {
    const rootSrcPath = path.resolve(process.cwd(), rootProject.src);
    for (const project of projects) {
      if (project.prefix === '/') continue;
      const prefixName = project.prefix.replace(/^\//, '');
      const conflictPath = path.join(rootSrcPath, prefixName);
      if (nativeFs.existsSync(conflictPath)) {
        TUI.warn(`Potential conflict: Root project has "${prefixName}/" folder which may conflict with project prefix "${project.prefix}".`);
        TUI.warn(`Content at "${rootProject.src}/${prefixName}/" will be overwritten by project "${project.src}".`);
      }
    }
  }
}

/* ── Build ─────────────────────────────────────────────────── */

/**
 * Build all projects in a workspace.
 */
export async function buildWorkspace(
  workspaceConfig: WorkspaceRootConfig,
  opts: { isDev?: boolean; offline?: boolean; quiet?: boolean; verbose?: boolean; noCache?: boolean } = {}
): Promise<void> {
  const CWD = process.cwd();
  const rootOutDir = path.resolve(CWD, workspaceConfig.out || 'site');
  const totalElapsed = TUI.timer();

  const workspace = workspaceConfig.workspace!;
  const flatProjects = flattenWorkspaceProjects(workspace.projects || []);
  workspace.projects = flatProjects;
  validateProjects(flatProjects);

  // Extract global defaults
  const globalDefaults: Record<string, any> = {};
  const skipKeys = ['workspace', 'projects', 'out', '_resolvedPath'];
  for (const key of Object.keys(workspaceConfig)) {
    if (!skipKeys.includes(key) && !key.startsWith('_')) {
      globalDefaults[key] = workspaceConfig[key];
    }
  }

  // Sort: root project first, then alphabetical
  const sorted = [...flatProjects].sort((a, b) => {
    if (a.prefix === '/') return -1;
    if (b.prefix === '/') return 1;
    return a.prefix.localeCompare(b.prefix);
  });

  if (!opts.quiet) {
    TUI.section(`Workspace Build (${sorted.length} projects)`);
  }

  // Ensure clean output directory
  await fs.ensureDir(rootOutDir);

  // Copy shared assets first
  const sharedAssetsDir = path.resolve(CWD, 'assets');
  if (nativeFs.existsSync(sharedAssetsDir)) {
    if (!opts.quiet) {
      TUI.item('Shared assets', path.relative(CWD, sharedAssetsDir), TUI.dim, TUI.cyan);
    }
  }

  // Copy workspace root static assets (if present)
  const workspaceStatic = workspaceConfig.static;

  if (workspaceStatic !== false) {
    await copyStaticAssets(
      { static: workspaceStatic, src: '' },
      rootOutDir,
      { cwd: CWD, quiet: opts.quiet }
    );
  }

  if (!opts.quiet) {
    TUI.footer(TUI.cyan);
  }

  // Pre-flight scan: inspect all projects in the workspace to discover any missing runtime dependencies
  // (official templates, plugins, engines, or semantic search peer dependencies) and install them in a
  // single batch before starting the project build loop.
  const preflightReqs: PreflightRequirements = {
    templates: [],
    plugins: [],
    engines: [],
    semanticSearch: false,
  };

  if (globalDefaults.template) preflightReqs.templates!.push(globalDefaults.template);
  if (globalDefaults.theme?.template) preflightReqs.templates!.push(globalDefaults.theme.template);
  if (globalDefaults.site?.template) preflightReqs.templates!.push(globalDefaults.site.template);
  if (globalDefaults.engine) preflightReqs.engines!.push(globalDefaults.engine);
  if (globalDefaults.plugins) {
    if (Array.isArray(globalDefaults.plugins)) {
      preflightReqs.plugins!.push(...globalDefaults.plugins);
    } else if (typeof globalDefaults.plugins === 'object') {
      for (const [k, v] of Object.entries(globalDefaults.plugins)) {
        if (v !== false) preflightReqs.plugins!.push(k);
        if (k === 'search' && (v as any)?.semantic) preflightReqs.semanticSearch = true;
      }
    }
  }

  const preflightCandidates = ['docmd.config.jsonc', 'docmd.config.json', 'docmd.config.ts', 'docmd.config.js', 'docmd.config.mjs', 'config.js'];
  for (const project of sorted) {
    const projectSrcDir = path.resolve(CWD, project.src);
    for (const c of preflightCandidates) {
      const p = path.join(projectSrcDir, c);
      if (nativeFs.existsSync(p)) {
        try {
          if (c.endsWith('.json') || c.endsWith('.jsonc')) {
            const parsed = parseJsonc(nativeFs.readFileSync(p, 'utf8'));
            if (parsed.template) preflightReqs.templates!.push(parsed.template);
            if (parsed.theme?.template) preflightReqs.templates!.push(parsed.theme.template);
            if (parsed.site?.template) preflightReqs.templates!.push(parsed.site.template);
            if (parsed.engine) preflightReqs.engines!.push(parsed.engine);
            if (parsed.plugins) {
              if (Array.isArray(parsed.plugins)) {
                preflightReqs.plugins!.push(...parsed.plugins);
              } else if (typeof parsed.plugins === 'object') {
                for (const [k, v] of Object.entries(parsed.plugins)) {
                  if (v !== false) preflightReqs.plugins!.push(k);
                  if (k === 'search' && (v as any)?.semantic) preflightReqs.semanticSearch = true;
                }
              }
            }
            if (parsed.search?.semantic || parsed.search?.engine === 'semantic') {
              preflightReqs.semanticSearch = true;
            }
          } else {
            const content = nativeFs.readFileSync(p, 'utf8');
            const templateMatch = content.match(/template:\s*['"]([^'"]+)['"]/);
            if (templateMatch) preflightReqs.templates!.push(templateMatch[1]);
            if (/semantic:\s*true/.test(content)) preflightReqs.semanticSearch = true;
            const engineMatch = content.match(/engine:\s*['"]([^'"]+)['"]/);
            if (engineMatch) preflightReqs.engines!.push(engineMatch[1]);
          }
        } catch { /* ignore parse errors in pre-flight */ }
        break;
      }
    }
  }

  await preflightEnsureRuntimeDeps(preflightReqs, CWD);

  let totalPages = 0;
  let totalConcerns = 0;

  for (let pIdx = 0; pIdx < sorted.length; pIdx++) {
    const project = sorted[pIdx];
    const prefix = project.prefix === '/' ? '/' : project.prefix.replace(/\/$/, '');
    const projectSrcDir = path.resolve(CWD, project.src);

    const candidates = ['docmd.config.jsonc', 'docmd.config.json', 'docmd.config.ts', 'docmd.config.js', 'docmd.config.mjs', 'config.js'];
    let resolvedConfigName: string | null = null;
    for (const c of candidates) {
      if (nativeFs.existsSync(path.join(projectSrcDir, c))) {
        resolvedConfigName = c;
        break;
      }
    }
    const configFileToUse = resolvedConfigName || 'docmd.config.js';

    const projectOutDir = prefix === '/'
      ? rootOutDir
      : path.join(rootOutDir, prefix.replace(/^\//, ''));

    const label = prefix === '/' ? '/ (root)' : prefix;
    const projectElapsed = TUI.timer();

    if (!opts.quiet) {
      if (opts.verbose) {
        TUI.section(`Building Project: ${label}`);
      } else {
        TUI.liveProgress(`${pIdx + 1}/${sorted.length} · ${label}`, pIdx, sorted.length);
      }
    }

    const originalCwd = process.cwd();
    process.chdir(projectSrcDir);

    try {
      process.env.DOCMD_PROJECT_OUT = projectOutDir;
      process.env.DOCMD_PROJECT_PREFIX = prefix;

      const result: any = await buildSite(configFileToUse, {
        isDev:   opts.isDev   || false,
        offline: opts.offline || false,
        noCache: opts.noCache || false,
        // Minimal workspace output: collapse per-project build chatter unless --verbose
        quiet:   opts.quiet || !opts.verbose,
        verbose: opts.verbose || false,
        skipPreflight: true,
        _sharedAssetsDir: nativeFs.existsSync(sharedAssetsDir) ? sharedAssetsDir : undefined,
        _globalDefaults: globalDefaults,
        _workspace: workspace,
        _activePrefix: prefix
      });

      const pagesBuilt = result?.pages ?? 0;
      const concernsFound = result?.concerns ?? 0;
      const wasCached = result?.cached === true;
      totalPages += pagesBuilt;
      totalConcerns += concernsFound;

      if (!opts.quiet) {
        if (opts.verbose) {
          TUI.footer(TUI.cyan);
        } else {
          TUI.projectLine({
            label,
            pages: pagesBuilt,
            duration: wasCached ? `cached · ${projectElapsed()}` : projectElapsed(),
            concerns: concernsFound
          });
        }
      }

    } catch (err: any) {
      if (!opts.quiet) {
        TUI.projectLine({ label, error: err.message || String(err) });
      }
      if (!opts.isDev) process.exit(1);
    } finally {
      process.chdir(originalCwd);
      delete process.env.DOCMD_PROJECT_OUT;
      delete process.env.DOCMD_PROJECT_PREFIX;
    }
  }

  if (!opts.quiet) {
    TUI.clearLiveProgress();
    const totalSize = await getDirectorySize(rootOutDir);
    console.log('');
    TUI.success(`Build complete. ${sorted.length} projects (${totalPages} pages · ${formatBytes(totalSize)}) → ${path.relative(CWD, rootOutDir)}/ in ${totalElapsed()}.`);
    if (totalConcerns > 0) {
      TUI.warn(`Doctor: ${totalConcerns} total ${totalConcerns === 1 ? 'concern' : 'concerns'} across workspace - run 'docmd doctor' to inspect`);
    }
    console.log('');
  }
}

/* ── Single Project Build ────────────────── */

async function buildWorkspaceProject(
  project: ProjectEntry,
  workspaceConfig: WorkspaceRootConfig,
  opts: { isDev?: boolean; offline?: boolean; quiet?: boolean; verbose?: boolean; targetFiles?: string[]; skipHeavyPlugins?: boolean } = {}
): Promise<void> {
  const CWD = process.cwd();
  const rootOutDir = path.resolve(CWD, workspaceConfig.out || 'site');
  const workspace = workspaceConfig.workspace!;
  const prefix = project.prefix === '/' ? '/' : project.prefix.replace(/\/$/, '');
  const projectSrcDir = path.resolve(CWD, project.src);

  const candidates = ['docmd.config.jsonc', 'docmd.config.json', 'docmd.config.ts', 'docmd.config.js', 'docmd.config.mjs', 'config.js'];
  let resolvedConfigName: string | null = null;
  for (const c of candidates) {
    if (nativeFs.existsSync(path.join(projectSrcDir, c))) {
      resolvedConfigName = c;
      break;
    }
  }
  const configFileToUse = resolvedConfigName || 'docmd.config.js';

  const projectOutDir = prefix === '/'
    ? rootOutDir
    : path.join(rootOutDir, prefix.replace(/^\//, ''));

  const label = prefix === '/' ? '/ (root)' : prefix;

  const originalCwd = process.cwd();
  process.chdir(projectSrcDir);

  try {
    process.env.DOCMD_PROJECT_OUT = projectOutDir;
    process.env.DOCMD_PROJECT_PREFIX = prefix;

    const sharedAssetsDir = path.resolve(CWD, 'assets');
    if (nativeFs.existsSync(sharedAssetsDir)) {
      await fs.ensureDir(path.join(projectOutDir, 'assets'));
      await fs.copy(sharedAssetsDir, path.join(projectOutDir, 'assets'));
    }

    const globalDefaults: Record<string, any> = {};
    const skipKeys = ['workspace', 'projects', 'out', '_resolvedPath'];
    for (const key of Object.keys(workspaceConfig)) {
      if (!skipKeys.includes(key) && !key.startsWith('_')) {
        globalDefaults[key] = workspaceConfig[key];
      }
    }

    await buildSite(configFileToUse, {
      isDev: opts.isDev || false,
      offline: opts.offline || false,
      quiet: true,
      // Forward --verbose to the per-project build so container
      // normaliser issues are listed per file in verbose mode.
      verbose: opts.verbose || false,
      targetFiles: opts.targetFiles,
      skipHeavyPlugins: opts.skipHeavyPlugins === true,
      noCache: true,
      _globalDefaults: globalDefaults,
      _workspace: workspace,
      _activePrefix: prefix
    });

  } catch (err: any) {
    TUI.error(`Build failed for ${label}`, err.message);
    throw err;
  } finally {
    process.chdir(originalCwd);
    delete process.env.DOCMD_PROJECT_OUT;
    delete process.env.DOCMD_PROJECT_PREFIX;
  }
}

/**
 * The docs source directory (absolute) of one workspace project: its own
 * config's `src`, resolved against the project directory. Null when the
 * project's config cannot be loaded. Plugin actions use it (through
 * `ctx.docsRootOf`) to keep their data next to the docs of the page that
 * called them.
 */
export async function loadProjectDocsRoot(
  project: ProjectEntry,
  workspaceConfig: WorkspaceRootConfig,
  cwd: string = process.cwd()
): Promise<string | null> {
  const projectDir = path.resolve(cwd, project.src);
  // The same global defaults buildWorkspaceProject passes, so a root-level `src` applies here too.
  const globalDefaults: Record<string, unknown> = {};
  for (const key of Object.keys(workspaceConfig)) {
    if (!['workspace', 'projects', 'out', '_resolvedPath'].includes(key) && !key.startsWith('_')) {
      globalDefaults[key] = workspaceConfig[key];
    }
  }
  try {
    const config = await loadConfig('docmd.config.js', { cwd: projectDir, isDev: true, quiet: true, _globalDefaults: globalDefaults });
    return path.resolve(projectDir, config.src);
  } catch {
    return null;
  }
}

/**
 * Collect and merge plugins from the workspace root config and all subprojects.
 */
export async function collectWorkspacePlugins(
  workspaceConfig: WorkspaceRootConfig,
  cwd: string = process.cwd()
): Promise<Record<string, any>> {
  const merged: Record<string, any> = {};

  const addPlugins = (plugins: unknown) => {
    if (!plugins) return;
    if (Array.isArray(plugins)) {
      for (const item of plugins) {
        if (typeof item === 'string' && merged[item] === undefined) {
          merged[item] = true;
        }
      }
    } else if (typeof plugins === 'object') {
      for (const [name, val] of Object.entries(plugins)) {
        if (val !== false && (merged[name] === undefined || merged[name] === false)) {
          merged[name] = val;
        }
      }
    }
  };

  addPlugins(workspaceConfig.plugins);

  const globalDefaults: Record<string, unknown> = {};
  for (const key of Object.keys(workspaceConfig)) {
    if (!['workspace', 'projects', 'out', '_resolvedPath'].includes(key) && !key.startsWith('_')) {
      globalDefaults[key] = workspaceConfig[key];
    }
  }

  if (workspaceConfig.workspace?.projects) {
    for (const project of workspaceConfig.workspace.projects) {
      const projectDir = path.resolve(cwd, project.src);
      try {
        const pConfig = await loadConfig('docmd.config.js', { cwd: projectDir, isDev: true, quiet: true, _globalDefaults: globalDefaults });
        addPlugins(pConfig?.plugins);
      } catch {
        // ignore errors reading child project config
      }
    }
  }

  return merged;
}

/* ── Dev Server Wrapper ────────────────────────────────────── */

/**
 * Start dev server for workspace mode.
 */
export async function devWorkspace(
  workspaceConfig: WorkspaceRootConfig,
  opts: { port?: string; host?: string; preserve?: boolean } = {}
): Promise<void> {
  try {
    await buildWorkspace(workspaceConfig, { isDev: true });
  } catch (err: any) {
    TUI.error('Initial build failed', err.message);
  }

  const CWD = process.cwd();
  const rootOutDir = path.resolve(CWD, workspaceConfig.out || 'site');

  const { serveStatic, findAvailablePort, formatPathForDisplay, getNetworkIp, openBrowser } = await import('../utils/dev-utils.js');
  const http = await import('http');
  const { createActionHost } = await import('../server/action-host.js');

  const state = { outputDir: rootOutDir };
  const server = http.createServer((req: any, res: any) => serveStatic(req, res, state.outputDir));

  const PORT = parseInt(opts.port || process.env.PORT || '3000', 10);
  const port = await findAvailablePort(PORT);

  let host: import('../server/action-host.js').ActionHost | undefined;

  // Subproject directory → docs source directory, read by the action dispatcher on every call.
  const docsRoots = new Map<string, string>();
  const refreshDocsRoot = async (project: ProjectEntry) => {
    const docsRoot = await loadProjectDocsRoot(project, workspaceConfig, CWD);
    if (docsRoot) docsRoots.set(path.resolve(CWD, project.src), docsRoot);
    else docsRoots.delete(path.resolve(CWD, project.src));
  };
  for (const project of workspaceConfig.workspace!.projects) await refreshDocsRoot(project);

  function broadcastReload() {
    host?.broadcastReload();
  }

  // Phase 1.D: default to loopback. Pass --host 0.0.0.0 to expose on LAN
  // (with the verifyClient callback below still guarding the Origin header).
  const BIND_HOST = opts.host || process.env.DOCMD_HOST || '127.0.0.1';

  server.listen(port, BIND_HOST, () => {
    if (BIND_HOST !== '127.0.0.1' && BIND_HOST !== '::1' && BIND_HOST !== 'localhost') {
      TUI.warn(`Workspace dev server bound to ${BIND_HOST} (LAN). verifyClient guards Origin.`);
    }
    const networkIp = getNetworkIp();
    // Phase 1.D: CWE-1385 CSWSH fix (N-S1). Even when bound to LAN, the
    // verifyClient callback rejects any Origin that isn't loopback or the
    // LAN IP returned by getNetworkIp(). The shared action host owns the
    // WebSocket server and the plugin dispatcher.
    (async () => {
      try {
        const workspacePlugins = await collectWorkspacePlugins(workspaceConfig, CWD);
        const actionHostConfig = {
          ...workspaceConfig,
          plugins: workspacePlugins,
        };
        const subprojectDirs = (workspaceConfig.workspace?.projects || []).map((p) => path.resolve(CWD, p.src));
        const subprojectNodeModules = subprojectDirs.map((dir) => path.join(dir, 'node_modules'));

        host = await createActionHost({
          server,
          mode: 'dev',
          projectRoot: CWD,
          config: actionHostConfig as any,
          verifyClient: createOriginVerify(networkIp ? [networkIp] : []),
          getWorkerPool: () => undefined,
          resolvePaths: [CWD, path.join(CWD, 'node_modules'), ...subprojectDirs, ...subprojectNodeModules],
          workspaceDocsRoots: docsRoots,
          // Workspace dev has no per-project rebuild entry point: its watcher
          // rebuilds and reloads. Plugins calling requestRebuild get this error.
          rebuild: async () => {
            throw new Error('Rebuild is not available in workspace dev: write the source files and the workspace watcher will rebuild and reload');
          },
        });
      } catch (err: any) {
        TUI.warn(`Workspace plugin dispatcher setup: ${err.message}`);
      }
    })();

    const localUrl = `http://127.0.0.1:${port}`;
    const networkUrl = networkIp ? `http://${networkIp}:${port}` : null;

    TUI.section('Workspace Dev Server Running', TUI.green);
    TUI.item('', '', TUI.dim, TUI.green);
    TUI.item('Local Access', localUrl, TUI.bold, TUI.green);
    if (networkUrl) {
      TUI.item('Network Access', networkUrl, TUI.bold, TUI.green);
    }
    TUI.item('Serving from', formatPathForDisplay(rootOutDir, CWD), TUI.dim, TUI.green);
    TUI.item('', '', TUI.dim, TUI.green);

    const workspace = workspaceConfig.workspace!;
    for (const project of workspace.projects) {
      const pfx = project.prefix === '/' ? '/' : project.prefix;
      TUI.item('Project', localUrl + pfx, TUI.dim, TUI.green);
    }
    TUI.item('', '', TUI.dim, TUI.green);
    TUI.footer(TUI.green);

    // Auto-launch localhost URL in default browser
    openBrowser(localUrl);
  });

  let isRebuilding = false;
  let rebuildTimeout: any = null;
  let lastContentRebuildAt = 0;
  let lastConfigRebuildAt = 0;
  // Quiet windows after a rebuild to absorb phantom fs.watch events macOS
  // emits for newly-written nearby files. The primary defence is the
  // content-signature check (FileSignatureTracker) below; these are
  // secondary cushions.
  //   - 1000ms after a content rebuild
  //   - 2500ms after a full workspace config rebuild (cascades everywhere)
  const CONTENT_QUIET_MS = 1000;
  const CONFIG_QUIET_MS = 2500;
  // Tracks each watched file's mtime+size signature so phantom fs.watch
  // events that don't actually mutate the file are silently ignored.
  const signatureTracker = new FileSignatureTracker();

  // Snapshot each project's JSON config so dev edits can classify visual-only vs full changes
  const projectConfigSnapshots = new Map<string, Record<string, any> | null>();
  const readProjectConfigSnapshot = (srcDir: string): Record<string, any> | null => {
    for (const c of ['docmd.config.jsonc', 'docmd.config.json']) {
      const p = path.join(srcDir, c);
      if (nativeFs.existsSync(p)) {
        try { return parseJsonc(nativeFs.readFileSync(p, 'utf8')); } catch { return null; }
      }
    }
    return null;
  };

  const workspace = workspaceConfig.workspace!;
  for (const project of workspace.projects) {
    const projectSrcDir = path.resolve(CWD, project.src);

    if (!nativeFs.existsSync(projectSrcDir)) continue;
    projectConfigSnapshots.set(projectSrcDir, readProjectConfigSnapshot(projectSrcDir));

    nativeFs.watch(projectSrcDir, { recursive: true }, (event, filename) => {
      if (!filename) return;

      // Post-rebuild quiet period
      if (Date.now() - lastContentRebuildAt < CONTENT_QUIET_MS) return;
      if (Date.now() - lastConfigRebuildAt < CONFIG_QUIET_MS) return;

      if (filename.includes('.git') || filename.includes('node_modules') ||
          filename.includes('.threads') ||
          filename.split(/[/\\]/).some((seg) => seg.startsWith('.')) ||
          filename.includes('.DS_Store') ||
          filename.includes('docmd.config-') || filename.endsWith('.js.bak')) return;

      // Exclude build output
      const resolvedOut = path.resolve(CWD, workspaceConfig.out || 'site');
      const filePath = path.resolve(projectSrcDir, filename);
      if (filePath.startsWith(resolvedOut + path.sep) || filePath === resolvedOut) return;

      // Content-signature gate: ignore phantom events that don't actually
      // mutate the file (Spotlight reindex, iCloud sync, etc.).
      if (!signatureTracker.hasChanged(filePath)) return;

      if (rebuildTimeout) clearTimeout(rebuildTimeout);
      rebuildTimeout = setTimeout(async () => {
        if (isRebuilding) return;
        isRebuilding = true;

        const isNavUpdate = filename.includes('navigation.json');
        const isConfigUpdate = (filename.includes('docmd.config') && !filename.includes('docmd.config-')) || isNavUpdate;
        const label = project.prefix === '/' ? '/' : project.prefix;
        const displayPath = filename.replace(/^[^/]+\//, '');
        const rebuildElapsed = TUI.timer();

        let skipHeavyPlugins = false;
        if (isConfigUpdate) {
          if (isNavUpdate) {
            skipHeavyPlugins = true;
          } else {
            const prevCfg = projectConfigSnapshots.get(projectSrcDir);
            const nextCfg = readProjectConfigSnapshot(projectSrcDir);
            projectConfigSnapshots.set(projectSrcDir, nextCfg);
            if (classifyConfigChange(prevCfg, nextCfg) === 'visual-only') {
              skipHeavyPlugins = true;
            }
          }
          TUI.step(
            skipHeavyPlugins
              ? `Applying visual/layout config update [${label}]`
              : `Reloading config and rebuilding [${label}]`,
            'WAIT',
            TUI.blue,
            true
          );
        } else {
          TUI.step(`Rebuilding [${label}] ${displayPath}`, 'WAIT', TUI.blue, true);
        }

        try {
          const fullChangedPath = path.resolve(projectSrcDir, filename);
          await buildWorkspaceProject(project, workspaceConfig, {
            isDev: true,
            targetFiles: isConfigUpdate ? undefined : [fullChangedPath],
            skipHeavyPlugins,
          });
          if (isConfigUpdate) {
            lastConfigRebuildAt = Date.now();
            signatureTracker.reset();
            await refreshDocsRoot(project);
          } else {
            lastContentRebuildAt = Date.now();
          }
          const { wasWrittenByRpc } = await import('@docmd/runtime');
          if (!wasWrittenByRpc(fullChangedPath)) {
            broadcastReload();
          }
          TUI.step(`Rebuilt [${label}] ${isConfigUpdate ? 'with new config' : displayPath} in ${rebuildElapsed()}`, 'DONE', TUI.blue, true);
        } catch (err: any) {
          TUI.step(`Rebuild [${label}] ${displayPath}`, 'FAIL', TUI.blue, true);
          TUI.error('Rebuild failed', err.message);
        } finally {
          isRebuilding = false;
        }
      }, 600); // 600ms idle: rebuild only after user stops saving
    });
  }

  if (workspaceConfig._resolvedPath && nativeFs.existsSync(workspaceConfig._resolvedPath)) {
    let rootConfigDebounce: any = null;
    // Watch the parent directory rather than the file directly — far more
    // stable on macOS, where direct-file fs.watch fires phantom events from
    // Spotlight / iCloud / Time Machine.
    const rootConfigPath = workspaceConfig._resolvedPath;
    const rootConfigDir = path.dirname(rootConfigPath);
    const rootConfigBaseName = path.basename(rootConfigPath);

    nativeFs.watch(rootConfigDir, (event, filename) => {
      if (!filename) return;
      if (filename !== rootConfigBaseName) return;

      // Post-rebuild quiet period
      if (Date.now() - lastConfigRebuildAt < CONFIG_QUIET_MS) return;

      // Content-signature gate: ignore phantom events that don't actually
      // mutate the file.
      if (!signatureTracker.hasChanged(rootConfigPath)) return;

      if (rootConfigDebounce) clearTimeout(rootConfigDebounce);
      rootConfigDebounce = setTimeout(async () => {
        rootConfigDebounce = null;
        if (isRebuilding) return;
        isRebuilding = true;

        const rebuildElapsed = TUI.timer();
        TUI.step('Reloading workspace config...', 'WAIT', TUI.blue, true);

        try {
          const { detectWorkspace } = await import('./workspace.js');
          const newWorkspaceConfig = await detectWorkspace(rootConfigBaseName);
          if (newWorkspaceConfig) {
            Object.assign(workspaceConfig, newWorkspaceConfig);
            await buildWorkspace(newWorkspaceConfig, { isDev: true, quiet: true });
            lastConfigRebuildAt = Date.now();
            signatureTracker.reset();
            broadcastReload();
            TUI.step(`Rebuilt entire workspace with new config in ${rebuildElapsed()}`, 'DONE', TUI.blue, true);
          }
        } catch (err: any) {
          TUI.step('Workspace Rebuild', 'FAIL', TUI.blue, true);
          TUI.error('Rebuild failed', err.message);
        } finally {
          isRebuilding = false;
        }
      }, 500);
    });
  }

  if (nativeFs.existsSync(path.resolve(CWD, 'assets'))) {
    const sharedAssetsDir = path.resolve(CWD, 'assets');
    nativeFs.watch(sharedAssetsDir, { recursive: true }, (event, filename) => {
      if (!filename) return;
      // Post-rebuild quiet period
      if (Date.now() - lastContentRebuildAt < CONTENT_QUIET_MS) return;
      if (Date.now() - lastConfigRebuildAt < CONFIG_QUIET_MS) return;

      // Content-signature gate: ignore phantom events that don't actually
      // mutate the file.
      const filePath = path.resolve(sharedAssetsDir, filename);
      if (!signatureTracker.hasChanged(filePath)) return;

      if (rebuildTimeout) clearTimeout(rebuildTimeout);
      rebuildTimeout = setTimeout(async () => {
        if (isRebuilding) return;
        isRebuilding = true;

        const rebuildElapsed = TUI.timer();
        const relAsset = path.relative(sharedAssetsDir, filePath);
        TUI.step(`Syncing shared asset: ${relAsset}`, 'WAIT', TUI.blue, true);

        try {
          // Surgical asset copy: sync ONLY the modified file to every mounted project output
          if (nativeFs.existsSync(filePath) && nativeFs.statSync(filePath).isFile()) {
            const projects = workspaceConfig.workspace?.projects || [];
            await Promise.all(
              projects.map(async (proj) => {
                const pfx = proj.prefix === '/' ? '' : proj.prefix.replace(/^\/|\/$/g, '');
                const dest = pfx
                  ? path.join(rootOutDir, pfx, 'assets', relAsset)
                  : path.join(rootOutDir, 'assets', relAsset);
                await fs.ensureDir(path.dirname(dest));
                await nativeFs.promises.copyFile(filePath, dest);
              })
            );
          } else {
            await buildWorkspace(workspaceConfig, { isDev: true, quiet: true });
          }
          lastContentRebuildAt = Date.now();
          broadcastReload();
          TUI.step(`Synced shared asset ${relAsset} in ${rebuildElapsed()}`, 'DONE', TUI.blue, true);
        } catch (err: any) {
          TUI.step(`Sync shared asset ${relAsset}`, 'FAIL', TUI.blue, true);
          TUI.error('Asset sync failed', err.message);
        } finally {
          isRebuilding = false;
        }
      }, 200);
    });
  }

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', (data) => {
      if (data[0] === 0x03) {
        process.emit('SIGINT' as any);
      }
    });
  }

  let isShuttingDown = false;
  process.on('SIGINT', () => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    TUI.success('Shutting down workspace dev server...\n');
    server.close();
    // A plugin's onShutdown callback must not be able to hang Ctrl+C.
    setTimeout(() => process.exit(0), 3000).unref();
    void (host ? host.close() : Promise.resolve()).finally(() => process.exit(0));
  });
}

/* ── Helpers ───────────────────────────────────────────────── */

async function getDirectorySize(dir: string): Promise<number> {
  let total = 0;
  try {
    const entries = await nativeFs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        total += await getDirectorySize(fullPath);
      } else {
        const stat = await nativeFs.promises.stat(fullPath);
        total += stat.size;
      }
    }
  } catch { /* ignore */ }
  return total;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}