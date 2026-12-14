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

import path from 'path';
import fs from 'fs';
import { validateConfig, normalizeNavPaths } from '@docmd/parser';
import { parseJsonc } from '@docmd/utils';
import { normalizeConfig } from './config-schema.js';
import { buildAutoNav } from './auto-router.js';
import { pathToFileURL } from 'url';
import { TUI, getProjectStore, sha256String } from '@docmd/api';

/**
 * Auto-infer branding assets (`favicon`, `logo`) and GitHub `editLink` for Zero-Config
 * projects strictly from the project's own root directory (`cwd`), never walking up
 * into parent directories.
 */
export function inferZeroConfigDefaults(cwd: string, srcDir: string): {
  favicon?: string;
  logo?: string | { light: string; dark: string; alt?: string };
  editLink?: { enabled: boolean; baseUrl: string };
} {
  const result: {
    favicon?: string;
    logo?: string | { light: string; dark: string; alt?: string };
    editLink?: { enabled: boolean; baseUrl: string };
  } = {};

  const searchBases: Array<{ diskDir: string; publicPrefix: string }> = [
    { diskDir: path.join(cwd, 'public'), publicPrefix: '' },
    { diskDir: path.join(cwd, 'static'), publicPrefix: '' },
    { diskDir: path.join(cwd, 'assets', 'images'), publicPrefix: 'assets/images/' },
    { diskDir: path.join(cwd, 'assets'), publicPrefix: 'assets/' },
  ];
  if (srcDir && srcDir !== '.') {
    searchBases.push(
      { diskDir: path.join(cwd, srcDir, 'public'), publicPrefix: '' },
      { diskDir: path.join(cwd, srcDir, 'static'), publicPrefix: '' },
      { diskDir: path.join(cwd, srcDir, 'assets', 'images'), publicPrefix: 'assets/images/' },
      { diskDir: path.join(cwd, srcDir, 'assets'), publicPrefix: 'assets/' },
    );
  }

  // 1. Favicon inference
  const faviconNames = ['favicon.svg', 'favicon.ico', 'favicon.png'];
  outerFav: for (const { diskDir, publicPrefix } of searchBases) {
    for (const name of faviconNames) {
      if (fs.existsSync(path.join(diskDir, name))) {
        result.favicon = `${publicPrefix}${name}`;
        break outerFav;
      }
    }
  }

  // 2. Logo inference (prefers light + dark pair, then single logo.*)
  const exts = ['svg', 'png', 'webp'];
  outerLogo: for (const { diskDir, publicPrefix } of searchBases) {
    for (const ext of exts) {
      const lightName = `logo-light.${ext}`;
      const darkName = `logo-dark.${ext}`;
      if (fs.existsSync(path.join(diskDir, lightName)) && fs.existsSync(path.join(diskDir, darkName))) {
        result.logo = {
          light: `${publicPrefix}${lightName}`,
          dark: `${publicPrefix}${darkName}`,
        };
        break outerLogo;
      }
    }
    for (const ext of exts) {
      const singleName = `logo.${ext}`;
      if (fs.existsSync(path.join(diskDir, singleName))) {
        result.logo = `${publicPrefix}${singleName}`;
        break outerLogo;
      }
    }
  }

  // 3. GitHub editLink inference (strictly when `.git/config` is inside `cwd` itself)
  try {
    const gitConfigPath = path.join(cwd, '.git', 'config');
    if (fs.existsSync(gitConfigPath)) {
      const gitText = fs.readFileSync(gitConfigPath, 'utf8');
      const urlMatch = gitText.match(/\[remote\s+"origin"\][^[]*?url\s*=\s*(.+)/);
      const rawUrl = urlMatch?.[1]?.trim().replace(/^["']|["']$/g, '') || '';
      let ghRepo: string | null = null;
      const sshMatch = rawUrl.match(/^git@github\.com:([^/]+\/[^/]+?)(?:\.git)?$/i);
      const httpsMatch = rawUrl.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
      if (sshMatch) ghRepo = sshMatch[1];
      else if (httpsMatch) ghRepo = httpsMatch[1];

      if (ghRepo) {
        let branch = 'main';
        const headPath = path.join(cwd, '.git', 'HEAD');
        if (fs.existsSync(headPath)) {
          const headText = fs.readFileSync(headPath, 'utf8').trim();
          const refMatch = headText.match(/^ref:\s*refs\/heads\/(.+)$/);
          if (refMatch && refMatch[1]) branch = refMatch[1].trim();
        }
        const cleanSrcSeg = (!srcDir || srcDir === '.') ? '' : srcDir.split('/').filter(Boolean).join('/');
        const cleanSrc = cleanSrcSeg ? `/${cleanSrcSeg}` : '';
        result.editLink = {
          enabled: true,
          baseUrl: `https://github.com/${ghRepo}/edit/${branch}${cleanSrc}`,
        };
      }
    }
  } catch { /* ignore */ }

  return result;
}

/**
 * Read the GitHub-style pathname from the project's git remote, if any.
 * Walks up to find .git/config (handles sub-project checkouts). Returns
 * the pathname component (e.g. "owner/repo") or null. Non-GitHub remotes
 * return null and the warning is skipped.
 */
function readGitHubRemotePathname(startDir: string): string | null {
  try {
    let dir = path.resolve(startDir);
    while (true) {
      const cfg = path.join(dir, '.git', 'config');
      if (fs.existsSync(cfg)) {
        const text = fs.readFileSync(cfg, 'utf8');
        const urlMatch = text.match(/\[remote\s+"origin"\][^[]*?url\s*=\s*(.+)/);
        const url = urlMatch?.[1]?.trim().replace(/^["']|["']$/g, '');
        if (!url) return null;
        // SSH form: git@github.com:owner/repo.git
        const ssh = url.match(/git@[^:]+:(.+?)(?:\.git)?$/);
        if (ssh) return ssh[1];
        // HTTPS form: https://github.com/owner/repo.git
        const https = url.match(/^https?:\/\/[^/]+\/(.+?)(?:\.git)?$/);
        if (https) return https[1];
        // Already a plain pathname
        if (/^[\w.-]+\/[\w.-]+$/.test(url)) return url;
        return null;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch { /* ignore — no warning emitted */ }
  return null;
}

function hasMarkdownFiles(dir: string, maxDepth = 2, currentDepth = 0): boolean {
  if (currentDepth > maxDepth) return false;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'site' || entry.name === 'dist' || entry.name === 'out') continue;
      if (entry.isFile() && (entry.name.endsWith('.md') || entry.name.endsWith('.markdown') || entry.name.endsWith('.mdx') || entry.name.endsWith('.ejs'))) return true;
      if (entry.isDirectory()) {
        if (hasMarkdownFiles(path.join(dir, entry.name), maxDepth, currentDepth + 1)) return true;
      }
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Deep-clone a resolved config object into plain JS structures while preserving
 * function values (such as custom component renderers in `plugins.mdx.components`).
 * Undefined object properties are omitted to match JSON-clone normalisation.
 */
export function cloneConfigPreservingFunctions<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString() as unknown as T;
  }
  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags) as unknown as T;
  }
  if (seen.has(value as object)) {
    return undefined as unknown as T;
  }
  seen.add(value as object);
  try {
    if (Array.isArray(value)) {
      return value.map((item) =>
        item === undefined ? null : cloneConfigPreservingFunctions(item, seen)
      ) as unknown as T;
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v === undefined) continue;
      const cloned = cloneConfigPreservingFunctions(v, seen);
      if (cloned !== undefined) {
        out[k] = cloned;
      }
    }
    return out as T;
  } finally {
    seen.delete(value as object);
  }
}

/**
 * Produce a strictly JSON-serialisable snapshot of a resolved config safe for
 * passing via `worker_threads` `workerData` (strips runtime handles like
 * `_workerPool` and any JS function values such as MDX component renderers).
 */
export function serializeConfigForWorker(config: any): any {
  const workerConfig = { ...config };
  delete workerConfig._workerPool;
  return JSON.parse(JSON.stringify(workerConfig));
}

function detectHeuristics(cwd: string, srcDir: string) {
  const absSrcDir = path.join(cwd, srcDir);
  let items: any[] = [];
  try {
    items = fs.readdirSync(absSrcDir, { withFileTypes: true });
  } catch {
    return { versions: null, i18n: null };
  }

  const versionFolders: string[] = [];
  const localeFolders: string[] = [];

  const langMap: Record<string, string> = {
    en: 'English',
    de: 'Deutsch',
    zh: '简体中文',
    'zh-tw': '繁體中文',
    fr: 'Français',
    ja: '日本語',
    es: 'Español',
    ru: 'Русский',
    tr: 'Türkçe',
    hi: 'हिन्दी',
    ko: '한국어',
    ar: 'العربية',
    he: 'עברית',
    fa: 'فارسی',
    ur: 'اردو'
  };
  const rtlBases = new Set(['ar', 'he', 'fa', 'ur', 'dv', 'ps', 'yi']);
  const buildLocaleEntry = (loc: string) => {
    const base = loc.toLowerCase().split(/[-_]/)[0];
    const entry: any = {
      id: loc,
      label: langMap[loc.toLowerCase()] || loc.toUpperCase()
    };
    if (rtlBases.has(base)) entry.dir = 'rtl';
    return entry;
  };

  const isVersion = (name: string) => /^v\d/i.test(name);
  const isLocale = (name: string) => /^[a-z]{2}(-[A-Z]{2})?$/i.test(name);

  for (const item of items) {
    if (!item.isDirectory()) continue;
    if (item.name.startsWith('.') || item.name === 'node_modules') continue;

    if (isVersion(item.name)) {
      versionFolders.push(item.name);
    } else if (isLocale(item.name)) {
      localeFolders.push(item.name);
    }
  }

  // Sort versions descending (v0.8, v0.7, etc.)
  versionFolders.sort((a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' }));

  let finalVersions: any = null;
  let finalI18n: any = null;

  if (versionFolders.length > 0) {
    finalVersions = {
      all: versionFolders.map(v => ({
        id: v,
        dir: path.join(srcDir, v),
        label: v
      })),
      current: versionFolders[0]
    };

    // Check if the current/first version contains locales
    const currentVerDir = path.join(absSrcDir, versionFolders[0]);
    if (fs.existsSync(currentVerDir)) {
      try {
        const verItems = fs.readdirSync(currentVerDir, { withFileTypes: true });
        const verLocales = verItems
          .filter(item => item.isDirectory() && isLocale(item.name))
          .map(item => item.name);
        
        if (verLocales.length > 0) {
          const defaultLoc = verLocales.includes('en') ? 'en' : verLocales[0];
          finalI18n = {
            default: defaultLoc,
            locales: verLocales.map(buildLocaleEntry)
          };
        }
      } catch { /* ignore read errors */ }
    }
  } else if (localeFolders.length > 0) {
    const defaultLoc = localeFolders.includes('en') ? 'en' : localeFolders[0];
    finalI18n = {
      default: defaultLoc,
      locales: localeFolders.map(buildLocaleEntry)
    };
  }

  return { versions: finalVersions, i18n: finalI18n };
}

async function buildZeroConfig(cwd: string, isDev = false, quiet = false, options: any = {}) {

  if (isDev && !quiet) {
    if (!(global as any).__DOCMD_ZERO_LOGGED) {
      TUI.info('Zero-Config mode activated. Analyzing directory...');
      (global as any).__DOCMD_ZERO_LOGGED = true;
    }
  }

  // Detect if there's a specific docs folder, otherwise use root
  const candidates = ['docs', 'src/docs', 'documentation', 'content'];
  let srcDir: string | null = null;
  for (const c of candidates) {
    if (fs.existsSync(path.join(cwd, c)) && hasMarkdownFiles(path.join(cwd, c), 2)) {
      srcDir = c;
      break;
    }
  }

  if (!srcDir) {
    // Check if the root directory itself has markdown files
    if (hasMarkdownFiles(cwd, 1)) {
      srcDir = '.';
    }
  }

  if (!srcDir) {
    TUI.error('Configuration Error', 'No documentation directory or files found.');
    TUI.info(`Zero-Config expects one of: ${candidates.join(', ')} or markdown files in the project root.`);
    TUI.info('Create one of these folders, place markdown files in the root, or provide a docmd.config.json file.');

    const err: any = new Error('No candidate documentation directory or files found.');
    err.silent = true;
    throw err;
  }

  const absSrcDir = path.join(cwd, srcDir);

  if (!hasMarkdownFiles(absSrcDir, 2)) {
    TUI.warn(`No documentation content found in ${absSrcDir}`);
    TUI.info('docmd expects markdown files in the source folder.');

    const err: any = new Error('No content found for documentation.');
    err.silent = true;
    throw err;
  }

  // Try extracting defaults from package.json
  let autoTitle = path.basename(cwd) || 'Documentation';
  let autoDesc = '';
  try {
    const pkgPath = path.join(cwd, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.name) {
        autoTitle = pkg.name.replace(/^@[^/]+\//, '').split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      }
      if (pkg.description) autoDesc = pkg.description;
    }
  } catch { /* ignore */ }

  const { versions, i18n } = detectHeuristics(cwd, srcDir);
  const inferred = inferZeroConfigDefaults(cwd, srcDir);

  // Dynamically build the navigation tree only if we do not have versions/locales at root
  // (otherwise navigation is handled at version/locale level)
  const autoNav = (!versions && !i18n) ? buildAutoNav(absSrcDir) : null;

  const autoConfig: any = {
    title: autoTitle,
    description: autoDesc,
    src: srcDir,
    out: 'site',
    layout: { spa: true },
    theme: { name: 'default', appearance: 'system' },
    ...(inferred.favicon ? { favicon: inferred.favicon } : {}),
    ...(inferred.logo ? { logo: inferred.logo } : {}),
    ...(inferred.editLink ? { editLink: inferred.editLink } : {}),
  };

  if (autoNav) {
    autoConfig.navigation = autoNav;
  }
  if (versions) {
    autoConfig.versions = versions;
  }
  if (i18n) {
    autoConfig.i18n = i18n;
  }

  // Materialize a clean, minimal `docmd.config.json` in interactive local writable dev
  // environments and track ownership via SHA-256 in `.docmd/state.json` (`docmd-auto` vs `user`).
  // Skips silently in CI, tests, containers without TTY, or read-only filesystems.
  const store = getProjectStore(cwd);
  const defaultJsonPath = path.join(cwd, 'docmd.config.json');
  if (
    isDev &&
    !quiet &&
    store.env.isInteractive &&
    !store.env.isCI &&
    !store.env.isTest &&
    store.canPersist() &&
    !fs.existsSync(defaultJsonPath)
  ) {
    try {
      const seedConfig: Record<string, any> = {
        title: autoTitle,
        ...(autoDesc ? { description: autoDesc } : {}),
        src: srcDir,
        out: 'site',
        cloud: {
          projectId: ''
        }
      };
      const serialized = JSON.stringify(seedConfig, null, 2) + '\n';
      fs.writeFileSync(defaultJsonPath, serialized, 'utf8');
      const nowIso = new Date().toISOString();
      store.writeState({
        config: {
          origin: 'docmd-auto',
          file: 'docmd.config.json',
          sha256: sha256String(serialized),
          generatedAt: nowIso,
          updatedAt: nowIso
        }
      });
      store.ensureGitignored();
      TUI.info('Created docmd.config.json (auto-managed until you edit it).');
    } catch {
      // Non-fatal: continue in-memory Zero-Config
    }
  }

  // Merge with global defaults — deep merge nested objects like plugins, layout, theme, cloud
  // so workspace-level keys cascade to child projects without being wiped.
  const merged = mergeWorkspaceDefaults(options._globalDefaults || {}, autoConfig);

  return normalizeConfig(merged, { isDev, strict: options.strict });
}

/**
 * Deep merge workspace global defaults with a child project config.
 *
 * For known nested object keys (`plugins`, `layout`, `theme`, `cloud`) the merge is
 * one level deeper: workspace keys act as defaults, child keys override
 * individual sub-keys while inheriting the rest.
 *
 * Example:
 *   workspace: { plugins: { ai: { projectId: 'x' }, seo: {} } }
 *   child:     { plugins: { math: true, seo: { desc: '...' } } }
 *   result:    { plugins: { ai: { projectId: 'x' }, math: true, seo: { desc: '...' } } }
 */
function mergeWorkspaceDefaults(
  defaults: Record<string, any>,
  child: Record<string, any>
): Record<string, any> {
  const deepMergeKeys = ['plugins', 'layout', 'theme', 'cloud'];
  const merged: Record<string, any> = { ...defaults, ...child };

  for (const key of deepMergeKeys) {
    const parentVal = defaults[key];
    const childVal = child[key];

    if (
      parentVal && typeof parentVal === 'object' && !Array.isArray(parentVal) &&
      childVal && typeof childVal === 'object' && !Array.isArray(childVal)
    ) {
      // Child keys win over parent keys, parent fills in gaps
      merged[key] = { ...parentVal, ...childVal };
      if (key === 'layout' && parentVal.banners && childVal.banners && typeof parentVal.banners === 'object' && typeof childVal.banners === 'object' && !Array.isArray(parentVal.banners) && !Array.isArray(childVal.banners)) {
        merged[key].banners = { ...parentVal.banners, ...childVal.banners };
      }
    }
  }

  return merged;
}

export async function loadConfig(configPath: string, options: any = {}) {
  // D-H1: honour an explicit `cwd` option (used by build.ts when the
  // caller passes --config <abs-path> from a foreign working dir). Falls
  // back to `process.cwd()` so existing callers continue to work.
  const cwd = options.cwd || process.cwd();

  let absoluteConfigPath = path.resolve(cwd, configPath);

  if (configPath === 'docmd.config.js') {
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
      const p = path.resolve(cwd, c);
      if (fs.existsSync(p)) {
        absoluteConfigPath = p;
        found = true;
        break;
      }
    }

    if (!found) {
      // Check if we have docs directory with markdown files or if root has them.
      // If we don't even have a docs directory, or if it's empty, auto-run init:
      const docCandidates = ['docs', 'src/docs', 'documentation', 'content'];
      let hasDocs = false;
      for (const d of docCandidates) {
        const dp = path.join(cwd, d);
        if (fs.existsSync(dp) && hasMarkdownFiles(dp, 2)) {
          hasDocs = true;
          break;
        }
      }

      if (!hasDocs && hasMarkdownFiles(cwd, 1)) {
        hasDocs = true;
      }

      if (!hasDocs) {
        if (process.argv.includes('--json') || options.quiet) {
          throw new Error('No documentation directory or configuration found.');
        }
        TUI.warn('No documentation or configuration found. Initializing new project...');
        const { initProject } = await import('../commands/init.js');
        await initProject();

        // Re-check config candidates
        for (const c of candidates) {
          const p = path.resolve(cwd, c);
          if (fs.existsSync(p)) {
            absoluteConfigPath = p;
            found = true;
            break;
          }
        }
      }

      if (!found) {
        // Fallback to Zero-Config if nothing is found to prevent crashing!
        if (!(global as any).__DOCMD_NO_CONFIG_LOGGED && !options.quiet) {
          TUI.warn('No config found. Running in auto mode. Run `docmd init` to create one.');
          (global as any).__DOCMD_NO_CONFIG_LOGGED = true;
        }
        const autoConfig = await buildZeroConfig(cwd, options.isDev, options.quiet, options);
        return cloneConfigPreservingFunctions(autoConfig);
      }
    }
  } else if (!fs.existsSync(absoluteConfigPath)) {
    throw new Error(`Config file not found: ${absoluteConfigPath}`);
  }

  // Cleanup any orphaned temp config files from previous failed reloads
  try {
      const configDir = path.dirname(absoluteConfigPath);
      const baseName = path.basename(absoluteConfigPath).split('.')[0];
      const files = fs.readdirSync(configDir);
      for (const file of files) {
          if (file.startsWith(`${baseName}-`) && (file.endsWith('.js') || file.endsWith('.mjs'))) {
              const fullPath = path.join(configDir, file);
              // If it has a timestamp-like suffix, it's one of ours
              if (/-[0-9]{13}\.(js|mjs)$/.test(file)) {
                  fs.unlinkSync(fullPath);
              }
          }
      }
  } catch { /* ignore cleanup errors */ }

  try {
    // Polyfill defineConfig globally so the config file works 
    // even if @docmd/core isn't installed locally in the target project.
    (global as any).defineConfig = (config: any) => config;

    // Use a timestamp to bypass ESM cache if file is likely changed
    const ts = Date.now();
    let configUrl = pathToFileURL(absoluteConfigPath).href + '?t=' + ts;
    let tempConfigPath: string | null = null;
    let rawConfig: any;

    try {
      if (absoluteConfigPath.endsWith('.json') || absoluteConfigPath.endsWith('.jsonc')) {
          const rawText = fs.readFileSync(absoluteConfigPath, 'utf-8');
          rawConfig = parseJsonc(rawText);

          // Ownership check for auto-generated Zero-Config files tracked in `.docmd/state.json`.
          // While the SHA-256 matches `docmd-auto`, dynamic heuristics (new version/locale dirs)
          // continue adapting seamlessly; the first user edit transitions permanently to `user`.
          const store = getProjectStore(cwd);
          if (store.exists()) {
              const state = store.readState();
              if (
                  state.config &&
                  state.config.origin === 'docmd-auto' &&
                  path.basename(absoluteConfigPath) === state.config.file
              ) {
                  const currentHash = sha256String(rawText);
                  if (currentHash === state.config.sha256) {
                      const srcDir = rawConfig.src || rawConfig.srcDir || 'docs';
                      const { versions, i18n } = detectHeuristics(cwd, srcDir);
                      const inferred = inferZeroConfigDefaults(cwd, srcDir);
                      if (versions && !rawConfig.versions) rawConfig.versions = versions;
                      if (i18n && !rawConfig.i18n) rawConfig.i18n = i18n;
                      if (inferred.favicon && !rawConfig.favicon) rawConfig.favicon = inferred.favicon;
                      if (inferred.logo && !rawConfig.logo) rawConfig.logo = inferred.logo;
                      if (inferred.editLink && !rawConfig.editLink && !rawConfig.layout?.editLink) {
                        rawConfig.editLink = inferred.editLink;
                      }
                  } else {
                      store.writeState({
                          config: {
                              ...state.config,
                              origin: 'user',
                              sha256: currentHash,
                              updatedAt: new Date().toISOString()
                          }
                      });
                  }
              }
          }
      } else {
          if (absoluteConfigPath.endsWith('.ts')) {
              const esbuild = await import('esbuild');
              tempConfigPath = absoluteConfigPath.replace(/\.ts$/, `-${ts}.mjs`);
              await esbuild.build({
                  entryPoints: [absoluteConfigPath],
                  outfile: tempConfigPath,
                  format: 'esm',
                  bundle: true,
                  packages: 'external',
                  platform: 'node',
                  target: 'node18'
              });
              configUrl = pathToFileURL(tempConfigPath).href;
          } else if (absoluteConfigPath.endsWith('.js') || absoluteConfigPath.endsWith('.mjs')) {
              // Copy to a temp file to guarantee cache bypass (query strings
              // are not always reliable for ESM cache busting in all Node versions)
              const ext = path.extname(absoluteConfigPath);
              tempConfigPath = absoluteConfigPath.replace(new RegExp(`\\${ext}$`), `-${ts}${ext}`);
              fs.copyFileSync(absoluteConfigPath, tempConfigPath);
              configUrl = pathToFileURL(tempConfigPath).href;
          }

          const rawModule = await import(configUrl);
          rawConfig = rawModule.default || rawModule;
      }
        
      // If user has 'search' or 'theme' at root, but no 'layout' object, they are legacy.
      const isLegacy = !rawConfig.layout && (
        rawConfig.search !== undefined ||
        (rawConfig.theme && rawConfig.theme.enableModeToggle !== undefined) ||
        rawConfig.sponsor
      );

      if (isLegacy) {
        TUI.error('Legacy Configuration Detected', 'Your docmd.config uses an outdated structure.');
        TUI.info(`Run ${TUI.cyan('docmd migrate')} to automatically upgrade your configuration.`);
      }

      validateConfig(rawConfig);
      const hasExplicitNav = 'navigation' in rawConfig;

      // Merge with global defaults: deep merge nested objects like plugins, layout, theme
      // so workspace-level keys (e.g. plugins.ai) cascade to child projects without
      // being wiped by a shallow spread when the child declares its own plugins key.
      const mergedConfig = mergeWorkspaceDefaults(options._globalDefaults || {}, rawConfig);

      const normalized = normalizeConfig(mergedConfig, { isDev: options.isDev, strict: options.strict });

      // Dev server always serves the output dir at root ('/'), regardless of
      // where the production site will live. If base was auto-derived from url
      // (e.g. '/my-repo/' for a GitHub Pages project site), every asset URL in
      // the generated HTML would point at '/my-repo/assets/...' while the dev
      // server only has '/assets/...', causing a 404 storm on localhost.
      // Neutralise any subpath base in dev so links match the dev server.
      // An explicit DOCMD_PROJECT_PREFIX env still wins (workspace dev uses it).
      // The DOCMD_DEV env is set by the semantic-search subprocess re-run so
      // child builds spawned from dev also get the override.
      const isDevContext = options.isDev || process.env.DOCMD_DEV === 'true';
      normalized._isDev = isDevContext;
      if (isDevContext && normalized._baseAutoDerived && !process.env.DOCMD_PROJECT_PREFIX) {
        normalized.base = '/';
        delete normalized._baseAutoDerived;
      }

      if (normalized._baseAutoDerived) {
        TUI.info(`${TUI.dim('base auto-derived from url:')} ${TUI.cyan(normalized._baseAutoDerived)}`);
      }

      // Cross-check `url` against the actual git remote. When a user renames a
      // GitHub Pages repo (gh-sub-parent → beta-test), the URL field often
      // goes stale, which silently breaks sitemap, canonical, og:url, AND
      // auto-derived asset paths — they keep pointing at the old pathname.
      // Warn loudly at build time so the user notices before deploying.
      // Only the last pathname segment matters: the URL doesn't encode the
      // owner (that's fixed by the host), so the repo name is what must match.
      // Skip in dev mode — the warning is only actionable before a real deploy.
      if (!options.quiet && !options.isDev && normalized.url && !process.env.DOCMD_PROJECT_PREFIX) {
        const remotePath = readGitHubRemotePathname(cwd);
        if (remotePath) {
          try {
            const parsedUrl = new URL(normalized.url);
            // Only compare repo slug on GitHub Pages hostnames (custom domains use subpaths for projects/versions)
            if (parsedUrl.hostname.toLowerCase().endsWith('.github.io')) {
              const urlRepo = parsedUrl.pathname.split('/').filter(Boolean).pop();
              const remoteRepo = remotePath.split('/').filter(Boolean).pop();
              if (urlRepo && remoteRepo && urlRepo !== remoteRepo) {
                TUI.warn(
                  `config.url points at "${normalized.url}" but the git remote is "${remotePath}". ` +
                  `Asset paths, sitemap, canonical, and og:url all use the stale repo name. ` +
                  `Update \`url\` in docmd.config.json to match the current repo.`,
                );
              }
            }
          } catch { /* malformed url — already caught elsewhere */ }
        }
      }

      // Navigation Handling: Prioritize local navigation.json in the project folder
      let navScanDir = path.resolve(cwd, normalized.srcDir);
      let localNavPath = path.join(navScanDir, 'navigation.json');

      // Adjust navScanDir if i18n is enabled to check in the default locale folder
      if (normalized.i18n?.default) {
        const localeScanDir = path.join(navScanDir, normalized.i18n.default);
        if (fs.existsSync(localeScanDir)) {
          navScanDir = localeScanDir;
          localNavPath = path.join(navScanDir, 'navigation.json');
        }
      }

      // If navigation.json exists locally, it ALWAYS wins over inherited global navigation
      if (fs.existsSync(localNavPath)) {
        try {
          normalized.navigation = JSON.parse(fs.readFileSync(localNavPath, 'utf-8'));
          // Normalise local navigation.json here. The inherited config nav
          // was already normalised by normalizeConfig() above, and auto-nav
          // self-normalises via normalizeInternalHref, so this is the only
          // nav source that previously bypassed trailing-slash / external
          // detection — which leaked slash-less paths into the sidebar and
          // prev/next while markdown content kept its slash.
          normalizeNavPaths(normalized.navigation);
        } catch (e: any) {
          TUI.error('Navigation Error', `Failed to parse ${localNavPath}: ${e.message}`);
        }
      } 
      // Otherwise, if we still don't have any navigation (not from global,
      // not from config, not from JSON), or the user explicitly set an
      // empty array (signalling "I have no nav, please auto-generate"),
      // check for localized/versioned nav or fallback to auto-nav.
      // Users can opt out of auto-nav entirely by setting `autoNav: false`.
      else if (normalized.autoNav === false) {
        // User explicitly disabled auto-nav; leave navigation as-is.
      }
      else if (!normalized.navigation || normalized.navigation.length === 0) {
        let hasNavInSubdirs = false;

        if (normalized.i18n?.default) {
          // Check if any locale dir has navigation.json
          hasNavInSubdirs = (normalized.i18n.locales || []).some((l: any) =>
            fs.existsSync(path.join(path.resolve(cwd, normalized.srcDir), l.id, 'navigation.json'))
          );
        }

        // Check if any version dir has navigation.json
        if (!hasNavInSubdirs && normalized.versions?.all?.length > 0) {
          hasNavInSubdirs = normalized.versions.all.some((v: any) => {
            const vDir = path.resolve(cwd, v.dir);
            if (fs.existsSync(path.join(vDir, 'navigation.json'))) return true;
            if (normalized.i18n?.default) {
              return fs.existsSync(path.join(vDir, normalized.i18n.default, 'navigation.json'));
            }
            return false;
          });
        }

        if (!hasNavInSubdirs) {
          const hasVersions = normalized.versions?.all?.length > 0;
          const hasI18n = !!normalized.i18n?.default;
          if (!hasVersions && !hasI18n) {
            if (!options.quiet && !(global as any).__DOCMD_ZERO_NAV_LOGGED) {
              TUI.info('No navigation settings found. Auto-generating with Zero-Config...');
              if (options.isDev) (global as any).__DOCMD_ZERO_NAV_LOGGED = true;
            }
            normalized.navigation = buildAutoNav(navScanDir);
          }
        }
      }

      normalized._resolvedPath = absoluteConfigPath;

      // Clone into plain JS objects while preserving function values (e.g.
      // `plugins.mdx.components` renderers). Worker pools serialise their own
      // structured-clone-safe snapshot via `serializeConfigForWorker()`.
      return cloneConfigPreservingFunctions(normalized);
    } finally {
      if (tempConfigPath && fs.existsSync(tempConfigPath)) {
          fs.unlinkSync(tempConfigPath);
      }
      // Clean up global to avoid pollution
      delete (global as any).defineConfig;
    }

  } catch (e: any) {
    if (e.message === 'Invalid configuration file.') throw e;
    throw new Error(`Error parsing config file: ${e.message}`);
  }
}
