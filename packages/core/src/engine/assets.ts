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
import { fsUtils as fs, safePath, resolveMonorepoPackageDir } from '@docmd/utils';
import esbuild from 'esbuild';
import { createRequire } from 'module';
import nativeFs from 'fs';
import { TUI } from '@docmd/tui';
import type { Asset, AssetKind, ResolvedAsset, TemplateAssetHook } from '@docmd/api';
import { getProjectStore, isDeniedSecretPath, sha256String } from '@docmd/runtime';

const _require = createRequire(import.meta.url);
import * as ui from '@docmd/ui';

const pkgUrl = new URL('../../package.json', import.meta.url);
const pkg = JSON.parse(nativeFs.readFileSync(pkgUrl, 'utf8'));

const COPYRIGHT_BANNER = `/*!
 * docmd (v${pkg.version})
 * Copyright (c) 2025-present docmd.io
 * License: MIT
 */`;

/**
 * An exclude pattern and the directory it is relative to: the directory of
 * the .gitignore it came from, or the project directory for `config.exclude`.
 * Unanchored patterns are matched against the path below `base` only, never
 * against the directories above it.
 */
interface ExcludePattern {
  pattern: string;
  base: string;
}

/**
 * Cache for parsed .gitignore patterns per root directory.
 */
const _gitignoreCache = new Map<string, ExcludePattern[]>();

/**
 * Read and parse .gitignore files up the directory tree from startDir.
 */
function getGitignorePatterns(startDir: string): ExcludePattern[] {
  const root = path.resolve(startDir);
  if (_gitignoreCache.has(root)) {
    return _gitignoreCache.get(root)!;
  }

  const patterns: ExcludePattern[] = [];
  const seenFiles = new Set<string>();
  let current: string | null = root;
  while (current) {
    const gitignorePath = path.join(current, '.gitignore');
    if (!seenFiles.has(gitignorePath)) {
      seenFiles.add(gitignorePath);
      try {
        if (nativeFs.existsSync(gitignorePath)) {
          const content = nativeFs.readFileSync(gitignorePath, 'utf8');
          for (const line of content.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            patterns.push({ pattern: trimmed, base: current });
          }
        }
      } catch {
        // Ignore read errors
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  // Also check process.cwd() if not reached
  const cwdGitignore = path.join(process.cwd(), '.gitignore');
  if (!seenFiles.has(cwdGitignore) && nativeFs.existsSync(cwdGitignore)) {
    try {
      const content = nativeFs.readFileSync(cwdGitignore, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        patterns.push({ pattern: trimmed, base: process.cwd() });
      }
    } catch {
      // Ignore read errors
    }
  }

  _gitignoreCache.set(root, patterns);
  return patterns;
}

/**
 * Check if a file or directory matches gitignore / exclude patterns.
 */
function isExcludedPath(fullPath: string, name: string, patterns: ExcludePattern[], projectRoot?: string): boolean {
  if (patterns.length === 0) return false;
  const normalizedPath = fullPath.replace(/\\/g, '/');
  const normalizedRoot = projectRoot ? path.resolve(projectRoot).replace(/\\/g, '/') : null;

  for (const { pattern: pat, base } of patterns) {
    // Detect anchored patterns (leading '/') — in gitignore, '/' means relative to the
    // directory containing the .gitignore, not the absolute filesystem path.
    const isAnchored = pat.startsWith('/');
    let start = 0;
    let end = pat.length;
    while (start < end && pat.charCodeAt(start) === 47 /* '/' */) start++;
    while (end > start && pat.charCodeAt(end - 1) === 47 /* '/' */) end--;
    const cleanPat = pat.slice(start, end);
    if (!cleanPat) continue;

    if (isAnchored && normalizedRoot) {
      // For anchored patterns, match only against the path relative to the project root.
      // This prevents '/airo' from matching '/Users/someone/github/airo/docs/page.md'.
      const relPath = normalizedPath.startsWith(normalizedRoot + '/')
        ? normalizedPath.slice(normalizedRoot.length + 1)
        : null;
      if (!relPath) continue;

      if (relPath === cleanPat || relPath.startsWith(cleanPat + '/')) return true;

      // Anchored wildcard match
      if (cleanPat.includes('*')) {
        try {
          const regexStr = cleanPat
            .replace(/[.+^${}()|[\]\\]/g, '\\$&')
            .replace(/\*\*/g, '.*')
            .replace(/\*/g, '[^/]*');
          const re = new RegExp(`^${regexStr}(/|$)`);
          if (re.test(relPath)) return true;
        } catch {
          // Ignore regex failure
        }
      }
      // Anchored patterns must not fall through to unanchored checks
      continue;
    }

    // Non-anchored pattern checks (match anywhere below the pattern's base).
    // The directories above the base are not part of the match: with the
    // project at /srv/site, the pattern `site/` must not hide every page.
    const normalizedBase = path.resolve(base).replace(/\\/g, '/');
    const scopedPath = normalizedPath.startsWith(normalizedBase + '/')
      ? normalizedPath.slice(normalizedBase.length)
      : null;

    // Exact name match (e.g. 'drafts' or 'secret.md')
    if (name === cleanPat) return true;

    // Suffix wildcard (e.g. '*.tmp.md' or '*.draft')
    if (cleanPat.startsWith('*.')) {
      const ext = cleanPat.slice(1);
      if (name.endsWith(ext)) return true;
    }

    // Prefix wildcard (e.g. 'draft-*')
    if (cleanPat.endsWith('*') && !cleanPat.includes('/')) {
      const prefix = cleanPat.slice(0, -1);
      if (name.startsWith(prefix)) return true;
    }

    // Directory segment match (e.g. 'drafts' anywhere below the base)
    if (scopedPath !== null && (scopedPath.includes(`/${cleanPat}/`) || scopedPath.endsWith(`/${cleanPat}`))) {
      return true;
    }

    // General glob wildcard match
    if (cleanPat.includes('*')) {
      try {
        const regexStr = cleanPat
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*\*/g, '.*')
          .replace(/\*/g, '[^/]*');
        const re = new RegExp(`(^|/)${regexStr}(/|$)`);
        if ((scopedPath !== null && re.test(scopedPath)) || re.test(name)) return true;
      } catch {
        // Ignore regex failure
      }
    }
  }
  return false;
}

/**
 * The single "is this entry hidden from doc discovery" predicate shared by
 * findFilesRecursive (list_docs/search_docs/build) and MCP read_doc.
 * `dir` is the directory that contains the entry `name`.
 */
export function isDocEntryHidden(dir: string, name: string, extraExclude: string[], projectRoot: string): boolean {
  // Explicitly ignore system files, git, node_modules, and standard build/temp dirs
  if (
    name === 'node_modules' ||
    name.startsWith('.') ||
    name === 'site' ||
    name === 'dist' ||
    name === '_docmd-search'
  ) {
    return true;
  }
  // Filter out items matching .gitignore or user-configured exclude patterns
  // config.exclude is relative to the project directory; a source dir
  // outside it falls back to the scan root.
  const cwd = path.resolve(process.cwd());
  const inCwd = path.resolve(dir) === cwd || path.resolve(dir).startsWith(cwd + path.sep);
  const excludeBase = inCwd ? cwd : path.resolve(projectRoot);
  const allExcludes: ExcludePattern[] = [
    ...extraExclude.map((pattern) => ({ pattern, base: excludeBase })),
    ...getGitignorePatterns(dir),
  ];
  return isExcludedPath(path.join(dir, name), name, allExcludes, projectRoot);
}

export async function findFilesRecursive(
  dir: string,
  extensions: string[],
  extraExclude: string[] = [],
  _projectRoot?: string
): Promise<string[]> {
  // Track the top-level source root so anchored gitignore patterns are resolved
  // relative to it rather than the absolute filesystem path.
  const projectRoot = _projectRoot ?? dir;
  let files: string[] = [];
  if (!await fs.exists(dir)) return [];

  const items = await nativeFs.promises.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(dir, item.name);

    if (isDocEntryHidden(dir, item.name, extraExclude, projectRoot)) {
      continue;
    }

    if (item.isDirectory()) {
      files = files.concat(await findFilesRecursive(fullPath, extensions, extraExclude, projectRoot));
    } else if (item.isFile()) {
      if (!extensions || extensions.includes(path.extname(item.name))) {
        files.push(fullPath);
      }
    }
  }
  return files;
}

/**
 * Copies static root assets directly to the build output directory (root).
 *
 * Supports:
 * - Zero-config auto-detection: if `public/` (or `static/`) exists at the project root or inside `config.src`,
 *   its directory hierarchy and contents are copied directly to `outputDir` (e.g. `public/work/fund.json` -> `site/work/fund.json`).
 * - Configurable `config.static`:
 *   - `false`: disables static root asset copying.
 *   - `string[]` or `string`: explicit list of directories or standalone files to copy to root.
 *     If a configured path does not exist, a warning is logged and the build continues.
 */
export async function copyStaticAssets(
  config: any,
  outputDir: string,
  options: any = {}
): Promise<void> {
  if (config.static === false) {
    return;
  }

  const CWD = options.cwd || process.cwd();
  await fs.ensureDir(outputDir);

  // Explicitly configured static entries
  if (Array.isArray(config.static)) {
    for (const item of config.static) {
      if (typeof item !== 'string' || !item.trim()) continue;
      const cleanItem = item.trim();

      const candidatePaths = [
        path.resolve(CWD, cleanItem)
      ];
      if (config.src && config.src !== '.') {
        candidatePaths.push(path.resolve(CWD, config.src, cleanItem));
      }

      let resolvedPath: string | null = null;
      for (const p of candidatePaths) {
        if (nativeFs.existsSync(p)) {
          resolvedPath = p;
          break;
        }
      }

      if (!resolvedPath) {
        if (!options.quiet) {
          TUI.warn(`[static] Configured path "${cleanItem}" does not exist, skipping.`);
        }
        continue;
      }

      try {
        const stat = await nativeFs.promises.stat(resolvedPath);
        if (stat.isDirectory()) {
          const baseName = path.basename(resolvedPath).toLowerCase();
          // If the directory itself represents the static container (e.g. "public", "static"),
          // copy its contents into outputDir. Otherwise (e.g. user specified "work" directory),
          // preserve the directory name under outputDir.
          if (baseName === 'public' || baseName === 'static') {
            await fs.copy(resolvedPath, outputDir);
          } else {
            const destDir = path.join(outputDir, path.basename(resolvedPath));
            await fs.ensureDir(destDir);
            await fs.copy(resolvedPath, destDir);
          }
        } else if (stat.isFile()) {
          let norm = cleanItem.replace(/\\/g, '/').replace(/^\/+/, '');
          if (config.src && norm.startsWith(`${config.src}/public/`)) {
            norm = norm.slice(`${config.src}/public/`.length);
          } else if (norm.startsWith('public/')) {
            norm = norm.slice('public/'.length);
          } else if (config.src && norm.startsWith(`${config.src}/static/`)) {
            norm = norm.slice(`${config.src}/static/`.length);
          } else if (norm.startsWith('static/')) {
            norm = norm.slice('static/'.length);
          } else if (config.src && norm.startsWith(`${config.src}/`)) {
            norm = norm.slice(`${config.src}/`.length);
          }
          const destFile = path.isAbsolute(cleanItem)
            ? path.join(outputDir, path.basename(cleanItem))
            : path.join(outputDir, norm);

          await fs.ensureDir(path.dirname(destFile));
          await fs.copy(resolvedPath, destFile);
        }
      } catch (err: any) {
        if (!options.quiet) {
          TUI.warn(`[static] Failed to copy "${cleanItem}": ${err.message}`);
        }
      }
    }
    return;
  }

  // Zero-config auto-detection: check public/ and static/ at project root and inside docs/
  const candidates: string[] = [
    path.resolve(CWD, 'public'),
    path.resolve(CWD, 'static')
  ];
  if (config.src && config.src !== '.') {
    candidates.push(path.resolve(CWD, config.src, 'public'));
    candidates.push(path.resolve(CWD, config.src, 'static'));
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);

    if (nativeFs.existsSync(candidate)) {
      try {
        const stat = await nativeFs.promises.stat(candidate);
        if (stat.isDirectory()) {
          await fs.copy(candidate, outputDir);
        }
      } catch (err: any) {
        if (!options.quiet) {
          TUI.warn(`[static] Failed to copy auto-detected directory "${candidate}": ${err.message}`);
        }
      }
    }
  }
}

export const copyPublicAssets = copyStaticAssets;

export async function prepareAssets(config: any, outputDir: string, options: any = {}) {
  const CWD = options.cwd || process.cwd();

  // 1. Core UI Assets
  const uiAssets = ui.getAssetsDir();
  if (await fs.exists(uiAssets)) await fs.copy(uiAssets, path.join(outputDir, 'assets'));

  // When stringMode is enabled, translations are baked into HTML at
  // build time. The client-side i18n runtime (docmd-i18n-strings.js) is
  // redundant and harmful — it reads/writes localStorage for locale
  // preferences which can cause client-side re-translation of already-
  // baked HTML. Remove it from the output so it's never fetched.
  if (config.i18n?.stringMode === true) {
    const i18nRuntimePath = path.join(outputDir, 'assets', 'js', 'docmd-i18n-strings.js');
    if (nativeFs.existsSync(i18nRuntimePath)) {
      nativeFs.unlinkSync(i18nRuntimePath);
    }
  }

  // 2. User Assets (Root)
  const userAssets = path.resolve(CWD, 'assets');
  if (await fs.exists(userAssets)) await fs.copy(userAssets, path.join(outputDir, 'assets'));

  // 3.5. User Assets (Docs Dir)
  if (config.src) {
    const srcAssets = path.resolve(CWD, config.src, 'assets');
    if (await fs.exists(srcAssets)) await fs.copy(srcAssets, path.join(outputDir, 'assets'));
  }

  // 3.6. Static Root Assets (zero-config public/ folder or user-configured static paths)
  await copyStaticAssets(config, outputDir, { ...options, cwd: CWD });
}

type AssetHook = (() => Asset[] | Promise<Asset[]>) & { _pluginName?: string; _pluginTriggers?: any };

interface BuildAssetHooks {
  assets?: AssetHook[];
  templateAssets?: Array<TemplateAssetHook & { _pluginName?: string }>;
}

function effectivePosition(asset: Asset, type: AssetKind): 'head' | 'body' | 'none' {
  if (type === 'static') return 'none';
  // Prefer the legacy alias when both are present so existing plugins retain
  // the placement that generator.ts historically used.
  const declared = asset.location ?? asset.position;
  if (declared === 'none') return 'none';
  if (declared === 'head') return 'head';
  // `footer` has historically shared the body injection bucket.
  if (declared === 'body' || declared === 'footer') return 'body';
  // Plugin assets historically default to the body, including CSS.
  return 'body';
}

function isExternalUrl(value: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value);
}

function freezeResolvedAsset(asset: ResolvedAsset): ResolvedAsset {
  const condition = asset.condition
    ? Object.freeze({
        ...asset.condition,
        ...(Array.isArray(asset.condition.pageHtmlMatches)
          ? { pageHtmlMatches: Object.freeze([...asset.condition.pageHtmlMatches]) }
          : {})
      })
    : undefined;
  const attributes = asset.attributes ? Object.freeze({ ...asset.attributes }) : undefined;

  return Object.freeze({
    ...asset,
    provider: Object.freeze({ ...asset.provider }),
    ...(attributes ? { attributes } : {}),
    ...(condition ? { condition } : {})
  });
}

/**
 * Resolve template and plugin asset declarations once for a build.
 *
 * The returned snapshot is deeply frozen because every post-build hook sees
 * the same value. It intentionally excludes core/theme/user directories and
 * files created later by post-build hooks; it is an asset declaration catalog,
 * not an output-directory manifest.
 */
export async function resolveBuildAssets(hooks: BuildAssetHooks): Promise<readonly ResolvedAsset[]> {
  const resolved: ResolvedAsset[] = [];

  for (const asset of hooks.templateAssets || []) {
    if (!asset?.path || (asset.type !== 'css' && asset.type !== 'js')) continue;
    resolved.push(freezeResolvedAsset({
      kind: 'file',
      type: asset.type,
      sourcePath: path.resolve(asset.path),
      outputPath: path.join('assets', 'template', path.basename(asset.path)).replace(/\\/g, '/'),
      priority: typeof asset.priority === 'number' ? asset.priority : 10,
      position: asset.position === 'head' || (!asset.position && asset.type === 'css') ? 'head' : 'body',
      ...(asset.condition ? { condition: asset.condition } : {}),
      provider: { kind: 'template', name: asset._pluginName || 'template' }
    }));
  }

  for (const getAssets of hooks.assets || []) {
    const assets = await getAssets();
    if (!Array.isArray(assets)) continue;

    for (const asset of assets) {
      if (!asset || (asset.type !== 'css' && asset.type !== 'js' && asset.type !== 'static')) continue;
      // Legacy aliases keep precedence because the two pre-resolver consumers
      // did the same when copying local files.
      const sourcePath = asset.src ?? asset.path;
      const outputPath = asset.dest ?? (asset.url && !isExternalUrl(asset.url) ? asset.url : undefined);
      const effectiveCondition = asset.condition ?? getAssets._pluginTriggers;
      const common = {
        type: asset.type,
        priority: typeof asset.priority === 'number' ? asset.priority : 20,
        position: effectivePosition(asset, asset.type),
        provider: { kind: 'plugin' as const, name: getAssets._pluginName || 'plugin' },
        ...(asset.attributes ? { attributes: asset.attributes } : {}),
        ...(asset.minify !== undefined ? { minify: asset.minify } : {}),
        ...(effectiveCondition ? { condition: effectiveCondition } : {})
      };

      if (typeof sourcePath === 'string' && sourcePath && typeof outputPath === 'string' && outputPath) {
        resolved.push(freezeResolvedAsset({
          ...common,
          kind: 'file',
          sourcePath: path.resolve(sourcePath),
          outputPath
        }));
      } else if ((asset.type === 'css' || asset.type === 'js') && typeof asset.url === 'string' && asset.url) {
        resolved.push(freezeResolvedAsset({
          ...common,
          kind: 'url',
          type: asset.type,
          url: asset.url
        }));
      }
    }
  }

  return Object.freeze(resolved);
}

/**
 * Copy local entries from a previously resolved asset snapshot.
 *
 * When `usedConditionalAssets` is supplied, any conditional/triggered asset
 * (`asset.condition`) that matched ZERO rendered pages across the entire build
 * is pruned (not copied into `outputDir`), saving disk space and deploy bandwidth
 * dynamically for all official and third-party plugins.
 */
export async function copyResolvedAssets(
  assets: readonly ResolvedAsset[],
  outputDir: string,
  usedConditionalAssets?: ReadonlySet<ResolvedAsset>,
) {
  for (const asset of assets) {
    if (asset.kind !== 'file') continue;
    if (usedConditionalAssets && asset.condition && !usedConditionalAssets.has(asset)) {
      continue;
    }
    let sourcePath = asset.sourcePath;
    if (asset.provider.kind === 'template' && !await fs.exists(sourcePath)) {
      const slug = String(asset.provider.name || '').replace(/^@docmd\//, '').replace(/^template-/, '');
      const tplDir = resolveMonorepoPackageDir('templates', slug, __dirname);
      const monorepoDist = tplDir ? path.join(tplDir, 'dist/assets', asset.type, path.basename(sourcePath)) : '';
      const monorepoSrc = tplDir ? path.join(tplDir, 'assets', asset.type, path.basename(sourcePath)) : '';
      if (monorepoDist && await fs.exists(monorepoDist)) {
        sourcePath = monorepoDist;
      } else if (monorepoSrc && await fs.exists(monorepoSrc)) {
        sourcePath = monorepoSrc;
      } else {
        continue;
      }
    }
    if (isDeniedSecretPath(sourcePath)) {
      throw new Error(`[docmd:assets] Refusing to copy sensitive file '${path.basename(sourcePath)}' from ${asset.provider.name}`);
    }
    const destPath = safePath(outputDir, asset.outputPath);
    await fs.ensureDir(path.dirname(destPath));

    // Preserve the existing plugin-copy behaviour: vendored JavaScript often
    // points at source maps that packages do not ship. Template JS was copied
    // verbatim before the shared resolver and remains so.
    if (asset.provider.kind === 'plugin' && asset.outputPath.endsWith('.js')) {
      try {
        const content = await fs.readFile(sourcePath, 'utf8');
        const stripped = content.replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '');
        await fs.writeFile(destPath, stripped);
      } catch {
        await fs.copy(sourcePath, destPath);
      }
    } else {
      await fs.copy(sourcePath, destPath);
    }
  }
}

function isLikelyAlreadyMinified(content: string): boolean {
  if (content.length <= 4096) return false;
  let newlines = 1;
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10) newlines++;
  }
  return (content.length / newlines) > 400;
}

/**
 * Recursively collect emitted asset files inside a build output directory.
 * Unlike `findFilesRecursive`, this intentionally does NOT apply `.gitignore`
 * or `config.exclude` because build output folders (e.g. `site/`) are normally
 * gitignored and would otherwise cause production minification to skip every file.
 */
async function walkOutputAssets(dir: string, extensions: string[]): Promise<string[]> {
  const results: string[] = [];
  if (!nativeFs.existsSync(dir)) return results;
  const items = await nativeFs.promises.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    if (item.name.startsWith('.') || item.name === 'node_modules') continue;
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results.push(...await walkOutputAssets(fullPath, extensions));
    } else if (item.isFile() && extensions.includes(path.extname(item.name).toLowerCase())) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Smart production minifier run AFTER all core, theme, template, plugin, and user
 * assets have been copied into `outputDir`.
 *
 * - Minifies `.css` and `.js` under `<outputDir>/assets/` PLUS any local user
 *   `theme.customCss` / `theme.customJs` output files.
 * - Intelligently skips:
 *   - Assets that declared `minify: false`
 *   - Already-minified `.min.js` / `.min.css` files
 *   - Vendored libraries under `assets/js/vendor/` or `assets/css/vendor/`
 *   - Already-minified bundles (`> 4 KB` and avg line length `> 400` chars without inline source maps)
 * - Strips stray inline `sourceMappingURL=data:...` trailers and runs esbuild in bounded parallel batches.
 */
export async function minifyOutputAssets(
  config: any,
  outputDir: string,
  resolvedAssets: readonly ResolvedAsset[] = [],
  options: any = {},
): Promise<void> {
  if (config.minify === false || options.isDev) return;

  const absOutputDir = path.resolve(outputDir);
  const noMinifyPaths = new Set<string>();
  const forceMinifyPaths = new Set<string>();
  for (const asset of resolvedAssets) {
    if (asset.kind === 'file') {
      if (asset.minify === false) noMinifyPaths.add(path.resolve(absOutputDir, asset.outputPath));
      else if (asset.minify === true) forceMinifyPaths.add(path.resolve(absOutputDir, asset.outputPath));
    }
  }

  const candidateSet = new Set<string>();
  const assetsDir = path.join(absOutputDir, 'assets');
  if (nativeFs.existsSync(assetsDir)) {
    const found = await walkOutputAssets(assetsDir, ['.css', '.js']);
    for (const f of found) candidateSet.add(path.resolve(f));
  }

  // Also include local user customCss / customJs files if they live inside outputDir
  const customFiles = [
    ...(Array.isArray(config.theme?.customCss) ? config.theme.customCss : []),
    ...(Array.isArray(config.theme?.customJs) ? config.theme.customJs : []),
  ];
  for (const rel of customFiles) {
    if (typeof rel !== 'string' || !rel.trim() || isExternalUrl(rel)) continue;
    const clean = rel.trim().replace(/^\/+/, '');
    const full = path.resolve(absOutputDir, clean);
    if (full.startsWith(absOutputDir + path.sep) && (full.endsWith('.css') || full.endsWith('.js')) && nativeFs.existsSync(full)) {
      candidateSet.add(full);
    }
  }

  const files = [...candidateSet];
  const CONCURRENCY = 8;
  const store = options._projectStore || getProjectStore(options.cwd || process.cwd());
  const minCacheDir = store.getCacheDir('assets', 'minified');

  for (let i = 0; i < files.length; i += CONCURRENCY) {
    const batch = files.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async (file) => {
      if (noMinifyPaths.has(file)) return;
      if (file.endsWith('.min.js') || file.endsWith('.min.css')) return;
      const norm = file.replace(/\\/g, '/');
      if (!forceMinifyPaths.has(file) && (norm.includes('/assets/js/vendor/') || norm.includes('/assets/css/vendor/'))) return;

      try {
        const ext = path.extname(file).toLowerCase();
        const raw = await nativeFs.promises.readFile(file, 'utf8');
        const inlineMapRe = /\r?\n?\/\/# sourceMappingURL=data:[^\r\n]*\s*$/;
        const hasInlineMap = inlineMapRe.test(raw);
        const content = hasInlineMap ? raw.replace(inlineMapRe, '') : raw;

        if (!hasInlineMap && isLikelyAlreadyMinified(content)) {
          return;
        }

        const cacheFile = minCacheDir
          ? path.join(minCacheDir, `${sha256String(`${pkg.version}:${ext}:${content}`)}${ext}`)
          : null;

        if (cacheFile && nativeFs.existsSync(cacheFile)) {
          await nativeFs.promises.copyFile(cacheFile, file);
          return;
        }

        const result = await esbuild.transform(content, {
          loader: ext.slice(1) as 'css' | 'js',
          minify: true,
          legalComments: 'none',
        });
        const minifiedOutput = COPYRIGHT_BANNER + '\n' + result.code;
        await nativeFs.promises.writeFile(file, minifiedOutput);
        if (cacheFile) {
          await nativeFs.promises.writeFile(cacheFile, minifiedOutput).catch(() => {});
        }
      } catch {
        // Ignore errors for non-standard files or mixed content
      }
    }));
  }
}

// Generate HTML Tag Helper
export function generateAssetTag(
  pathOrUrl: string,
  type: string,
  attributes: Record<string, any> = {},
  position?: 'head' | 'body' | 'none',
) {
  const effectiveAttrs: Record<string, any> = { ...attributes };
  if (
    type === 'js' &&
    position === 'body' &&
    effectiveAttrs.defer === undefined &&
    effectiveAttrs.async === undefined &&
    effectiveAttrs.type !== 'module'
  ) {
    effectiveAttrs.defer = true;
  }
  const attrs = Object.entries(effectiveAttrs)
    .filter(([, v]) => v !== false && v !== undefined && v !== null)
    .map(([k, v]) => (v === true ? k : `${k}="${v}"`))
    .join(' ');
  const attrSuffix = attrs ? ` ${attrs}` : '';
  if (type === 'css') return `<link rel="stylesheet" href="${pathOrUrl}"${attrSuffix}>`;
  if (type === 'js') return `<script src="${pathOrUrl}"${attrSuffix}></script>`;
  return '';
}