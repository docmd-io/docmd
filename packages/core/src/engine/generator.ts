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
import { fsUtils as fs, resolveTitle, resolveTitleSeparator, resolveTitleAppend } from '@docmd/utils';
import { createRequire } from 'module';
import { execSync } from 'child_process';

/**
 * Slug every segment of a relative file path, so the output path written to
 * disk matches the URL buildAutoNav generates for the same file.
 *
 * Example:  "SA/folder with space/page with space"
 *        →  "SA/folder-with-space/page-with-space"
 */
function slugifyOutputPath(p: string): string {
  return p.split('/').map(slugifyPathSegment).join('/');
}
import { generateAssetTag, findFilesRecursive } from './assets.js';
import { resolveTemplate } from './template-resolver.js';
import { generateHreflangTags } from './i18n.js';
import { buildAutoNav } from '../utils/auto-router.js';
import nativeFs from 'fs';

const _require = createRequire(import.meta.url);
import * as parser from '@docmd/parser';
import { TUI } from '@docmd/tui';
import { findPageNeighbors, findBreadcrumbs, normalizeNavPaths, createUrlContext, buildContextualUrl, buildAbsoluteContextualUrl, computePageUrls, sanitizeUrl, normaliseBaseTag, VariableRegistry, interpolateConfigVariables, slugifyPathSegment } from '@docmd/parser';
import * as ui from '@docmd/ui';
import type { ResolvedAsset } from '@docmd/api';
import { sha256String } from '@docmd/runtime';
import { computeMarkdownParseKey, type MarkdownParseCache } from './build-cache.js';



/* ── Core package version (for <meta name="generator">) ──────── */
const _pkgUrl = new URL('../../package.json', import.meta.url);
const _pkg = JSON.parse(nativeFs.readFileSync(_pkgUrl, 'utf8')) as { version: string };
const CORE_VERSION: string = _pkg.version;

/* ── Constants ────────────────────────────────────────────────── */

/** Number of pages to process concurrently in each batch. */
const BATCH_SIZE = 64;

/** Number of pages to write to disk concurrently. */
const WRITE_BATCH_SIZE = 128;

/* ── Git Root Detection (for edit links) ─────────────────────── */

/** Cached git repo metadata per working directory (cleared per top-level build). */
const _gitInfoCache = new Map<string, { root: string; commit: string; branch: string }>();

export function clearGitInfoCache(): void {
  _gitInfoCache.clear();
}

function getGitInfo(cwd: string): { root: string; commit: string; branch: string } {
  const key = path.resolve(cwd);
  const cached = _gitInfoCache.get(key);
  if (cached) return cached;

  let root = '';
  let commit = '';
  let branch = '';
  try {
    root = execSync('git rev-parse --show-toplevel', {
      cwd: key,
      stdio: ['pipe', 'pipe', 'ignore'],
      encoding: 'utf8'
    }).trim();
    if (root) {
      commit = execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['pipe', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
      branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: root, stdio: ['pipe', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
    }
  } catch {
    // Not a git repository
  }

  const info = { root, commit, branch };
  _gitInfoCache.set(key, info);
  return info;
}

function getGitRoot(): string | null {
  return getGitInfo(process.cwd()).root || null;
}

const RAW_HTML_TAGS = new Set(['pre', 'textarea', 'script', 'style']);

/**
 * Strip leading EJS indentation and blank lines from production HTML in O(n)
 * time while leaving `<pre>`, `<textarea>`, `<script>`, and `<style>` blocks
 * byte-for-byte untouched.
 */
function trimHtmlIndentation(html: string): string {
  const lower = html.toLowerCase();
  const len = html.length;
  const parts: string[] = [];
  let i = 0;
  let atLineStart = true;

  const pushTrimmed = (chunk: string) => {
    let out = '';
    for (let j = 0; j < chunk.length; j++) {
      const ch = chunk[j];
      if (atLineStart) {
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') continue;
        atLineStart = false;
      }
      out += ch;
      if (ch === '\n') atLineStart = true;
    }
    if (out) parts.push(out);
  };

  while (i < len) {
    const lt = lower.indexOf('<', i);
    if (lt === -1) {
      pushTrimmed(html.slice(i));
      break;
    }
    if (lt > i) pushTrimmed(html.slice(i, lt));

    let nameEnd = lt + 1;
    while (nameEnd < len && lower.charCodeAt(nameEnd) >= 97 && lower.charCodeAt(nameEnd) <= 122) {
      nameEnd++;
    }
    const tag = lower.slice(lt + 1, nameEnd);
    const nextCh = lower[nameEnd] || '';
    if (RAW_HTML_TAGS.has(tag) && (nextCh === '>' || nextCh === ' ' || nextCh === '\t' || nextCh === '\n' || nextCh === '\r')) {
      const openClose = lower.indexOf('>', nameEnd);
      const closeIdx = openClose === -1 ? -1 : lower.indexOf(`</${tag}`, openClose + 1);
      const endIdx = closeIdx === -1 ? -1 : lower.indexOf('>', closeIdx + tag.length + 2);
      if (endIdx !== -1) {
        parts.push(html.slice(lt, endIdx + 1));
        atLineStart = false;
        i = endIdx + 1;
        continue;
      }
    }
    parts.push('<');
    atLineStart = false;
    i = lt + 1;
  }
  return parts.join('');
}

/* ── Types ────────────────────────────────────────────────────── */

interface RenderPagesOptions {
  config: any;
  srcDir: string;
  fallbackSrcDir: string | null;
  outputDir: string;
  hooks: any;
  buildHash: string;
  options: any;
  outputPrefix?: string;
  /** docmd core version (e.g. "0.8.7"). Used for the <meta name="generator"> tag. */
  coreVersion?: string;
  /** Progress callback: (current, total) called after each batch completes. */
  onProgress?: (current: number, total: number) => void;
  /** Optional: only render specific files (relative to srcDir). Used for incremental dev rebuilds. */
  targetFiles?: string[];
  /** Plugin/template assets resolved once by the top-level build. */
  resolvedAssets: readonly ResolvedAsset[];
}

export async function renderPages({ config, srcDir, fallbackSrcDir, outputDir, hooks, buildHash, options, outputPrefix = '', coreVersion, onProgress, targetFiles, resolvedAssets }: RenderPagesOptions) {
  const { commit: gitCommit, branch: gitBranch } = getGitInfo(process.cwd());

  // Initialize VariableRegistry for this build phase
  const variableRegistry = new VariableRegistry({
    configVariables: config.variables,
    siteTitle: config.title || config.siteTitle,
    siteBase: config.base,
    cwd: process.cwd(),
    version: coreVersion || CORE_VERSION,
    gitCommit,
    gitBranch
  });
  config._variableRegistry = variableRegistry;

  // Interpolate dynamic variables in config strings (footer copyright, banners, titles)
  config = interpolateConfigVariables(config, variableRegistry);

  // Load Translations for the active locale
  const localeId = config._activeLocale?.id || null;
  const pluginTranslations = hooks.translations
    ? await hooks.translations.reduce(async (accP: any, fn: any) => ({ ...(await accP), ...(await fn(localeId)) }), {})
    : {};

  // Merge: system translations → plugin translations → user-provided locale translations
  const userLocaleTranslations = config._activeLocale?.translations || {};
  const strings = ui.loadTranslations(localeId, { ...pluginTranslations, ...userLocaleTranslations });
  const t = ui.createT(strings);

  // Resolve locale-specific navigation.json
  // Each locale dir has its own navigation.json; fall back to default locale's navigation
  if (config.i18n && config._activeLocale) {
    const localeNavPath = path.join(srcDir, 'navigation.json');
    try {
      if (nativeFs.existsSync(localeNavPath)) {
        const rawNav = await nativeFs.promises.readFile(localeNavPath, 'utf8');
        const parsedNav = JSON.parse(rawNav);
        normalizeNavPaths(parsedNav);
        config = { ...config, navigation: parsedNav };
      } else if (fallbackSrcDir) {
        // Fall back to default locale's navigation.json
        const fallbackNavPath = path.join(fallbackSrcDir, 'navigation.json');
        if (nativeFs.existsSync(fallbackNavPath)) {
          const rawNav = await nativeFs.promises.readFile(fallbackNavPath, 'utf8');
          const parsedNav = JSON.parse(rawNav);
          normalizeNavPaths(parsedNav);
          config = { ...config, navigation: parsedNav };
        }
      }
    } catch {
      TUI.warn(`Failed to parse locale navigation: ${localeNavPath}`);
    }
  }

  if (config.autoNav !== false && (!config.navigation || config.navigation.length === 0)) {
    const navDir = fallbackSrcDir || srcDir;
    config = { ...config, navigation: buildAutoNav(navDir) };
  }

  // Pass UI strings to the markdown processor (for locale-aware aria-labels etc.)
  const configWithStrings = { ...config, _uiStrings: strings };
  const mdProcessor = parser.createMarkdownProcessor(configWithStrings, (md: any) => hooks.markdownSetup.forEach((hook: any) => hook(md)));

  // Load Layout Templates
  const templates = {
    layout: await nativeFs.promises.readFile(ui.getTemplatePath('layout'), 'utf8'),
    noStyle: await nativeFs.promises.readFile(ui.getTemplatePath('no-style'), 'utf8'),
    navigation: await nativeFs.promises.readFile(ui.getTemplatePath('navigation'), 'utf8'),
    'docmd-search': await nativeFs.promises.readFile(ui.getTemplatePath('docmd-search'), 'utf8'),
  };

  // Load Partials
  const themeInitPath = path.join(ui.getTemplatesDir(), 'partials', 'theme-init.js');
  const themeInitScript = (await fs.exists(themeInitPath))
    ? `<script>${await nativeFs.promises.readFile(themeInitPath, 'utf8')}</script>`
    : '';

  // Footer Processing
  const footerHtml = config.footer?.content ? mdProcessor.renderInline(config.footer.content) : '';

  // --- 1. Identify Assets (Plugin + Template Injection) ---
  // Each entry is `{ priority, gen }` so we can sort by load order:
  //   0  = base (docmd-main.css)
  //   5  = theme colour overlay (docmd-theme-sky.css etc.)
  //   10 = template structure (NEW in 0.8.7)
  //   15 = user customCss (always wins)
  //   20 = other plugins
  // Within the same priority, the order of registration is preserved.
  //
  // Assets fall into two buckets per position:
  //   - `commonXxx`  — emitted on EVERY page (legacy behaviour)
  //   - `condXxx`    — gated by an AssetCondition; evaluated per page
  type AssetEntry = { priority: number; gen: (rel: string) => string; condition?: any; assetRef?: ResolvedAsset };
  const assetTags: { head: AssetEntry[]; body: AssetEntry[] } = {
    head: [],
    body: [],
  };
  const conditionalStaticAssets: ResolvedAsset[] = [];

  // Palette & Typography CSS for the built-in Default template (priority 12).
  // External templates declare their own lightweight `paletteCss` on their
  // PluginDescriptor; hooks.ts loads it automatically so @docmd/ui's
  // docmd-palettes.css is only linked when no external template provides one.
  const rawPalette = config.theme?.palette;
  const paletteName = typeof rawPalette === 'string' ? rawPalette.trim().toLowerCase() : (rawPalette && typeof rawPalette === 'object' ? 'custom' : 'default');
  const fontPreset = typeof config.theme?.font === 'string' ? config.theme.font.trim().toLowerCase() : 'default';
  const externalTemplateOwnsPalettes = Array.isArray(hooks.templateMeta) && hooks.templateMeta.some((m: any) => Boolean(m.paletteCss));
  const needsPaletteSheet = !externalTemplateOwnsPalettes && (
    (paletteName && paletteName !== 'default' && paletteName !== 'none' && paletteName !== 'custom') ||
    (fontPreset && fontPreset !== 'default')
  );
  if (needsPaletteSheet) {
    assetTags.head.push({
      priority: 12,
      gen: (rel: string) => generateAssetTag(`${rel}assets/css/docmd-palettes.css?v=${buildHash}`, 'css', {}, 'head'),
    });
  }
  // Custom palette object support: theme: { palette: { accent: '#7c3aed', accentDark: '#a78bfa' } }
  let customPaletteStyleTag = '';
  if (rawPalette && typeof rawPalette === 'object') {
    const safeColor = (v: unknown) => (typeof v === 'string' && /^(?:#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([a-zA-Z0-9#%,.\s\/-]+\))$/.test(v.trim())) ? v.trim() : '';
    const lightVars: string[] = [];
    const darkVars: string[] = [];
    const accent = safeColor((rawPalette as any).accent);
    const accentDark = safeColor((rawPalette as any).accentDark || (rawPalette as any).accent);
    const bg = safeColor((rawPalette as any).bg || (rawPalette as any).background);
    const bgDark = safeColor((rawPalette as any).bgDark || (rawPalette as any).backgroundDark);
    if (accent) lightVars.push(`--accent-color:${accent}`, `--link-color:${accent}`, `--sidebar-link-active-text:${accent}`, `--summer-accent:${accent}`);
    if (bg) lightVars.push(`--bg-color:${bg}`);
    if (accentDark) darkVars.push(`--accent-color:${accentDark}`, `--link-color:${accentDark}`, `--sidebar-link-active-text:${accentDark}`, `--summer-accent:${accentDark}`);
    if (bgDark) darkVars.push(`--bg-color:${bgDark}`);
    const rules = [
      lightVars.length ? `:root{${lightVars.join(';')}}` : '',
      darkVars.length ? `:root[data-theme="dark"]{${darkVars.join(';')}}` : '',
    ].filter(Boolean).join('');
    if (rules) customPaletteStyleTag = `<style id="docmd-custom-palette">${rules}</style>`;
  }
  // Lightbox (priority 20 — always last, compiler-gated to pages using lightbox/image-gallery)
  assetTags.body.push({
    priority: 20,
    condition: { pageHtmlMatches: ['lightbox', 'image-gallery'] },
    gen: (rel: string) => generateAssetTag(`${rel}assets/js/docmd-image-lightbox.js?v=${buildHash}`, 'js', { defer: true }, 'body'),
  });

  // Template and plugin declarations were normalized once by buildSite. The
  // same immutable records drive copying, page tags, and post-build hooks.
  for (const asset of resolvedAssets) {
    if (asset.position === 'none') {
      if (asset.condition) conditionalStaticAssets.push(asset);
      continue;
    }
    const gen = asset.kind === 'file'
      ? (rel: string) => generateAssetTag(`${rel}${asset.outputPath}?v=${buildHash}`, asset.type, asset.attributes, asset.position)
      : () => generateAssetTag(asset.url, asset.type, asset.attributes, asset.position);
    const bucket = asset.position === 'head' ? assetTags.head : assetTags.body;
    bucket.push({ priority: asset.priority, gen, condition: asset.condition, assetRef: asset });
  }

  // Sort each bucket by priority (stable). Conditional assets stay in the same
  // list — the per-page renderer filters them via the `condition` predicate.
  const sortByPriority = (a: { priority: number }, b: { priority: number }) => a.priority - b.priority;
  assetTags.head.sort(sortByPriority);
  assetTags.body.sort(sortByPriority);

  // --- 2. Process Content ---
  // Build a set of file paths that the auto-router designated as folder-level indexes
  // These are files where _sourceFile was stored when the auto-router reassigned them to '/'
  const navDesignatedIndexFiles = new Set<string>();
  const extractNavIndexes = (items: any[]) => {
    for (const item of items) {
      if (item.children) {
        extractNavIndexes(item.children);
      } else if (item._sourceFile) {
        // _sourceFile is the original path like '/highlighting/' - normalize to relative path
        // and strip trailing slash to match relWithoutExt format used during comparison
        navDesignatedIndexFiles.add(item._sourceFile.replace(/^\//, '').replace(/\/$/, ''));
      }
    }
  };
  if (config.navigation) extractNavIndexes(config.navigation);

  // Find .md/.markdown/.mdx files AND .ejs content files (EJS files are pre-rendered before markdown)
  // When fallbackSrcDir is set (non-default locale), scan the fallback dir as the canonical
  // file list, then check the locale dir for overrides per file.
  const scanDir = fallbackSrcDir || srcDir;
  const mdFiles = await findFilesRecursive(scanDir, ['.md', '.markdown', '.mdx', '.ejs'], config.exclude);

  // Build set of locale directory names to skip when scanning a non-locale-specific dir
  // This prevents locale subdirs inside old version dirs from being rendered as regular pages
  const localeIds = new Set((config._allLocales || []).map((l: any) => l.id));

  // ── Phase 2A: Parallel file reading + content processing ──────
  //
  // Instead of sequential read→parse→render per file, we batch the work:
  //   1. Read files in parallel (I/O bound — benefits from concurrency)
  //   2. Parse + render markdown (CPU bound — still sequential per-file but batched)
  //   3. Collect all pages, then render HTML templates + write in parallel

  interface PageEntry {
    relativePath: string;
    targetFilePath: string;
    isFallback: boolean;
  }

  // Build the file manifest (fast — just path resolution, no I/O)
  const fileManifest: PageEntry[] = [];

  for (const filePath of mdFiles) {
    const relativePath = path.relative(scanDir, filePath);

    // Skip files inside locale subdirectories when scanning a non-locale dir
    if (localeIds.size > 0 && !fallbackSrcDir) {
      const topDir = relativePath.split(path.sep)[0];
      if (localeIds.has(topDir)) continue;
    }

    let targetFilePath = filePath;
    let isFallback = false;

    // For non-default locales: check if the locale dir has this file
    if (fallbackSrcDir) {
      const localizedPath = path.join(srcDir, relativePath);
      if (nativeFs.existsSync(localizedPath)) {
        targetFilePath = localizedPath;
      } else {
        isFallback = true;
      }
    }

    fileManifest.push({ relativePath, targetFilePath, isFallback });
  }

  // Scan for locale-exclusive pages (exist only in the locale dir, not in fallback)
  if (fallbackSrcDir && nativeFs.existsSync(srcDir)) {
    const localeFiles = await findFilesRecursive(srcDir, ['.md', '.markdown', '.mdx', '.ejs']);
    const fallbackRelPaths = new Set(mdFiles.map(f => path.relative(scanDir, f)));

    for (const filePath of localeFiles) {
      const relativePath = path.relative(srcDir, filePath);
      if (fallbackRelPaths.has(relativePath)) continue;
      fileManifest.push({ relativePath, targetFilePath: filePath, isFallback: false });
    }
  }

  // --- 2. Filter by targetFiles (Incremental Build) ---
  const filteredManifest = targetFiles && targetFiles.length > 0
    ? fileManifest.filter(entry => {
        // targetFiles are usually absolute or relative to CWD.
        // We check if the entry's targetFilePath matches any of the targetFiles.
        return targetFiles.some(t => {
            const absTarget = path.resolve(process.cwd(), t);
            return entry.targetFilePath === absTarget || entry.relativePath === t;
        });
      })
    : fileManifest;

  // Total page count for progress reporting
  const totalFiles = filteredManifest.length;
  let processedCount = 0;

  // ── Process files in batches ──────────────────────────────────
  const pages: any[] = [];

  for (let batchStart = 0; batchStart < filteredManifest.length; batchStart += BATCH_SIZE) {
    const batch = filteredManifest.slice(batchStart, batchStart + BATCH_SIZE);

    // 1. Read all files in this batch concurrently
    const fileContents = await Promise.all(
      batch.map(entry => nativeFs.promises.readFile(entry.targetFilePath, 'utf8'))
    );

    // 2. Process each file in the batch
    for (let j = 0; j < batch.length; j++) {
      const { relativePath, targetFilePath, isFallback } = batch[j];
      let rawContent = fileContents[j];

      // Prepend a warning callout when falling back to default language
      if (isFallback) {
          const defaultLabel = config._allLocales?.find((l: any) => l.id === config._defaultLocale)?.label || config._defaultLocale;
          const activeLabel = config._activeLocale.label;
          const fallbackMsg = t('fallbackMessage', { active: activeLabel, default: defaultLabel });
          const callout = `\n::: callout warning\n${fallbackMsg}\n:::\n\n`;
          // Insert after frontmatter if present, otherwise prepend
          const fmEnd = rawContent.indexOf('\n---', 1);
          if (rawContent.startsWith('---') && fmEnd > 0) {
              const afterFm = fmEnd + 4; // skip \n---
              rawContent = rawContent.slice(0, afterFm) + '\n' + callout + rawContent.slice(afterFm);
          } else {
              rawContent = callout + rawContent;
          }
      }

      const filename = path.basename(relativePath).toLowerCase();
      const ext = path.extname(filename);
      const isIndex = filename.startsWith('index.');
      const isReadme = /^readme\.(md|markdown|mdx)$/i.test(filename);

      // Pre-render .ejs content files through lite-template before passing to markdown
      if (ext === '.ejs') {
        try {
          const fmRegex = /^(?:---[\r\n]+)([\s\S]*?)(?:[\r\n]+---(?:[\r\n]+|$))/;
          const fmMatch = rawContent.match(fmRegex);
          let ejsBody = rawContent;
          const fmData: Record<string, any> = {};
          let fmRaw = '';

          if (fmMatch) {
            fmRaw = fmMatch[0];
            ejsBody = rawContent.slice(fmRaw.length);
            const yamlStr = fmMatch[1];
            for (const line of yamlStr.split('\n')) {
              const kv = line.match(/^(\w+)\s*:\s*(.+)$/);
              if (kv) {
                let val: any = kv[2].trim();
                if (/^\d+$/.test(val)) val = parseInt(val, 10);
                else if (val === 'true') val = true;
                else if (val === 'false') val = false;
                else val = val.replace(/^["']|["']$/g, '');
                fmData[kv[1]] = val;
              }
            }
          }

          const renderedBody = await parser.renderTemplateAsync(ejsBody, {
            ...fmData
          }, { filename: targetFilePath });

          if (fmRaw) {
            rawContent = fmRaw + '\n' + renderedBody;
          } else {
            rawContent = renderedBody;
          }
        } catch (e) {
          TUI.warn(`Skipping EJS render error in ${relativePath}: ${(e as any).message}`);
          continue;
        }
      }

      // Treat README.md as index only if no index.md exists in the same folder
      const hasIndexInFolder = fileManifest.some(entry => {
        const b = path.basename(entry.targetFilePath).toLowerCase();
        return b.startsWith('index.') && path.dirname(entry.targetFilePath) === path.dirname(targetFilePath);
      });

      // Check if the auto-router designated this file as a folder-level index
      const relWithoutExt = relativePath.replace(/\.(md|markdown|mdx|ejs)$/i, '').replace(/\\/g, '/');
      const isNavDesignatedIndex = navDesignatedIndexFiles.has(relWithoutExt);
      const effectivelyIndex = isIndex || (isReadme && !hasIndexInFolder) || (isNavDesignatedIndex && !hasIndexInFolder);

      // Determine output path — slugify each path segment so that spaces and
      // URL-unsafe characters are replaced with hyphens, matching the URLs
      // generated by buildAutoNav in auto-router.ts. Computed BEFORE
      // processContentAsync so we can pass relativePathToRoot + isOfflineMode
      // through env; the markdown post-processor uses these to rewrite
      // internal hrefs for offline builds.
      const withoutExt = slugifyOutputPath(
        relativePath.replace(/\.(md|markdown|mdx|ejs)$/i, '').replace(/\\/g, '/')
      );
      const slugifiedDir = slugifyOutputPath(
        path.dirname(relativePath).replace(/\\/g, '/')
      );
      const htmlOutputPath = effectivelyIndex
        ? path.posix.join(outputPrefix, slugifiedDir, 'index.html').replace(/^\/?/, '')
        : path.posix.join(outputPrefix, withoutExt, 'index.html').replace(/^\/?/, '');
      // Compute relativePathToRoot from the *output* path so markdown
      // hrefs that target `/foo/` get rewritten to `./foo/index.html` (or
      // `../foo/index.html` for nested pages) — works in file:// AND on
      // HTTP servers AND on custom domains.
      const fileDir = path.dirname(htmlOutputPath);
      let relativePathToRootForMarkdown = path.relative(fileDir, '.');
      if (relativePathToRootForMarkdown === '') relativePathToRootForMarkdown = './';
      else relativePathToRootForMarkdown += '/';
      relativePathToRootForMarkdown = relativePathToRootForMarkdown.replace(/\\/g, '/');

      const pageUrlsForMarkdown = computePageUrls(htmlOutputPath, config.url || '', config.base || '/');

      const parseCache: MarkdownParseCache | null = (options as any)?._parseCache || null;
      const canUseParseCache =
        Boolean(parseCache) &&
        ext !== '.ejs' &&
        !rawContent.includes('{{') &&
        (!hooks.onBeforeParse || hooks.onBeforeParse.length === 0) &&
        (!hooks.onAfterParse || hooks.onAfterParse.length === 0);

      let parseCacheKey = '';
      let processed: any = null;
      if (canUseParseCache && parseCache) {
        const pluginSig = (hooks.markdownSetup || []).map((fn: any) => fn._pluginName || 'p').join(',');
        parseCacheKey = computeMarkdownParseKey({
          coreVersion: coreVersion || CORE_VERSION,
          rawContent,
          codeHighlight: config.theme?.codeHighlight !== false,
          isOfflineMode: options.offline === true,
          relativePathToRoot: relativePathToRootForMarkdown,
          outputPrefix,
          defaultLocale: String(config._defaultLocale || ''),
          base: String(config.base || '/'),
          strict: Boolean(config.strict),
          isIndex: effectivelyIndex,
          pluginSig,
        });
        const cachedParse = parseCache.get(parseCacheKey);
        if (cachedParse) {
          processed = {
            frontmatter: { ...cachedParse.frontmatter },
            htmlContent: cachedParse.htmlContent,
            headings: cachedParse.headings,
          };
        }
      }

      if (!processed) {
        processed = await parser.processContentAsync(
          rawContent,
          mdProcessor,
          config,
          {
            isIndex: effectivelyIndex,
            filePath: targetFilePath,
            // Offline-mode + relative-path context for the markdown post-processor.
            isOfflineMode: options.offline === true,
            relativePathToRoot: relativePathToRootForMarkdown,
            // M-5: tell the post-processor which locale is the default so it
            // can strip the default-locale prefix from absolute hrefs
            // (e.g. `/en/foo` from a `fr/` page → `/foo`, since the default
            // locale lives at root, not under its own prefix).
            defaultLocale: config._defaultLocale || null,
            allLocales: (config._allLocales || []).map((l: any) => l.id),
            outputPrefix: outputPrefix,
            // `src` (the docs folder) lets plugins find files that sit beside the content, such as the threads authors map.
            config: { base: config.base || '/', strict: Boolean(config.strict), src: typeof config.src === 'string' ? config.src : undefined },
            strict: Boolean(config.strict),
            pathname: pageUrlsForMarkdown.pathname,
            variableRegistry,
            slug: withoutExt,
            pageSlug: withoutExt,
            pagePath: pageUrlsForMarkdown.pathname || ('/' + htmlOutputPath.replace(/\/index\.html$/, '').replace(/^index\.html$/, '')),
            path: pageUrlsForMarkdown.pathname || ('/' + htmlOutputPath.replace(/\/index\.html$/, '').replace(/^index\.html$/, ''))
          },
          hooks
        );
        if (processed && canUseParseCache && parseCache && parseCacheKey) {
          parseCache.set(parseCacheKey, {
            frontmatter: { ...(processed.frontmatter || {}) },
            htmlContent: processed.htmlContent,
            headings: processed.headings || [],
          });
        }
      }
      if (!processed) continue;

      pages.push({ ...processed, sourcePath: targetFilePath, outputPath: htmlOutputPath, rawMarkdown: rawContent });
    }

    // Report progress after each batch
    processedCount += batch.length;
    if (onProgress) onProgress(processedCount, totalFiles);
  }

  // Two files can get one address ("my page.md" and "my-page.md"), and then one page
  // overwrites the other. Case is ignored, as macOS and Windows ignore it.
  const addressOwners = new Map<string, string>();
  for (const p of pages) {
    const key = p.outputPath.toLowerCase();
    const owner = addressOwners.get(key);
    if (owner === undefined) {
      addressOwners.set(key, p.sourcePath);
      continue;
    }
    const cwd = (options as any)?.cwd || process.cwd();
    TUI.warn(`"${path.relative(cwd, owner)}" and "${path.relative(cwd, p.sourcePath)}" get the same page address (${p.outputPath}), so one overwrites the other. Rename one of them.`);
  }

  // --- 2.5 onBeforeBuild (Data Indexing) ---
  // Run hooks on every pass (each locale has its own page set).
  // Show the section header only ONCE per top-level build to avoid
  // reprinting it for every locale × version combination.
  if (hooks.onBeforeBuild && hooks.onBeforeBuild.length > 0) {
    const showSection = !options.targetFiles;
    const sharedEngine = (options as any)?._buildEngine || null;
    const projectStore = (options as any)?._projectStore || null;
    const projectRoot = (options as any)?.cwd || process.cwd();
    const { createScopedEngine } = await import('@docmd/runtime');

    const baseBeforeBuildContext = {
      config,
      pages,
      tui: TUI,
      options: showSection ? { ...options, quiet: options.quiet || false } : options,
      projectStore,
      runWorkerTask(modulePath: string, functionName: string, args: any[]) {
        if (!config._workerPool) throw new Error('WorkerPool is not initialized');
        return config._workerPool.runTask({ type: 'plugin-task', modulePath, functionName, args });
      }
    };
    for (const hookFn of hooks.onBeforeBuild) {
      const pluginName = String((hookFn as any)._pluginName || 'plugin');
      const cacheDir = projectStore ? projectStore.getPluginCacheDir(pluginName) : null;
      const scopedEngine = sharedEngine
        ? createScopedEngine(sharedEngine, { projectRoot, outputDir, cacheDir })
        : undefined;
      await hookFn({
        ...baseBeforeBuildContext,
        engine: scopedEngine,
        cacheDir,
      });
    }
    // Section stays open — build.ts closes it after appending search.
  }

function normalizePageLayout(frontmatter: any): 'doc' | 'reference' | 'article' | 'landing' | 'blank' {
  if (frontmatter?.noStyle === true) return 'blank';
  const raw = String(frontmatter?.layout || '').trim().toLowerCase();
  if (raw === 'blank' || raw === 'raw' || raw === 'none' || raw === 'no-style') return 'blank';
  if (raw === 'reference' || raw === 'api') return 'reference';
  if (raw === 'article' || raw === 'blog' || raw === 'post') return 'article';
  if (raw === 'landing' || raw === 'page' || raw === 'full') return 'landing';
  return 'doc';
}

function computeReadingTime(rawMarkdown: string): number {
  const stripped = String(rawMarkdown || '')
    .replace(/^---[\s\S]*?---\s*/m, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/:::[a-zA-Z0-9_-]*[^\n]*/g, ' ')
    .replace(/[#*_`~>\[\]()!|]/g, ' ');
  const words = stripped.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

function extractArticleExcerpt(rawMarkdown: string, maxLen = 170): string {
  const body = String(rawMarkdown || '')
    .replace(/^---[\s\S]*?---\s*/m, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/:::[\s\S]*?:::/g, '');
  const paragraphs = body.split(/\n\s*\n/);
  for (const para of paragraphs) {
    let clean = para
      .replace(/^#+\s+.*/gm, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~>]/g, '');
    let prev = '';
    do {
      prev = clean;
      clean = clean.replace(/<[^>]+>/g, '');
    } while (clean !== prev);
    clean = clean.replace(/\s+/g, ' ').trim();
    if (clean.length >= 24) {
      if (clean.length <= maxLen) return clean;
      return clean.slice(0, maxLen).replace(/\s+\S*$/, '') + '...';
    }
  }
  return '';
}

  // --- 3. Render HTML (parallel template rendering + batched writes) ---
  // Collect article/blog metadata across all parsed pages for ::: blogs container hydration.
  const siteArticles: any[] = [];
  for (const p of pages) {
    const fm = p.frontmatter || {};
    if (fm.draft === true || fm.listed === false) continue;
    let pNavPath = '/' + p.outputPath.replace(/\\/g, '/').replace(/\/index\.html$/, '').replace(/^index\.html$/, '');
    if (pNavPath === '/.') pNavPath = '/';
    if (outputPrefix) {
      const prefixStr = '/' + outputPrefix.replace(/\/$/, '');
      if (pNavPath.startsWith(prefixStr + '/') || pNavPath === prefixStr) {
        pNavPath = pNavPath.substring(prefixStr.length) || '/';
      }
    }
    const pLayout = normalizePageLayout(fm);
    const isBlogChild = /^\/(blog|articles)\/.+/i.test(pNavPath);
    if (pLayout !== 'article' && !isBlogChild) continue;
    if (pNavPath === '/blog' || pNavPath === '/articles') continue;

    const rawDate = fm.date instanceof Date
      ? fm.date.toISOString().slice(0, 10)
      : (fm.date ? String(fm.date).trim() : '');
    const dateTs = rawDate ? (Date.parse(rawDate) || 0) : 0;
    const rawTags = Array.isArray(fm.tags)
      ? fm.tags.map((x: any) => String(x).trim()).filter(Boolean)
      : (typeof fm.tags === 'string' ? fm.tags.split(',').map((x: string) => x.trim()).filter(Boolean) : []);
    const authorName = typeof fm.author === 'string'
      ? fm.author
      : (fm.author && typeof fm.author === 'object' ? String(fm.author.name || '') : '');
    const authorRole = fm.author && typeof fm.author === 'object' ? String(fm.author.role || '') : (fm.authorRole ? String(fm.authorRole) : '');
    const authorAvatar = fm.author && typeof fm.author === 'object' ? String(fm.author.avatar || '') : (fm.authorAvatar ? String(fm.authorAvatar) : '');
    const readingTime = Number(fm.readingTime) || computeReadingTime(p.rawMarkdown || '');

    siteArticles.push({
      title: String(fm.title || 'Untitled'),
      path: pNavPath,
      description: fm.description ? String(fm.description) : '',
      excerpt: fm.excerpt ? String(fm.excerpt) : (fm.description ? String(fm.description) : extractArticleExcerpt(p.rawMarkdown || '')),
      date: rawDate,
      dateTs,
      author: authorName,
      authorRole,
      authorAvatar,
      tags: rawTags,
      cover: fm.cover ? String(fm.cover) : (fm.image ? String(fm.image) : ''),
      readingTime,
      featured: fm.featured === true,
      layout: pLayout,
    });
  }

  // Sort articles chronologically (newest first, tie-break by title) so article prev/next
  // navigation, the left-side blog rail, and the RSS feed always match ::: blogs order.
  siteArticles.sort((a, b) => {
    if (a.dateTs !== b.dateTs) return b.dateTs - a.dateTs;
    return (a.title || '').localeCompare(b.title || '');
  });

  // Auto-generate RSS 2.0 + Atom self-link feed whenever articles exist (unless blog.rss === false)
  const blogConfig = config.blog || {};
  const blogBaseSeg = String(blogConfig.path || '/blog').split('/').filter(Boolean).join('/') || 'blog';
  const rssEnabled = blogConfig.enabled !== false && blogConfig.rss !== false && siteArticles.length > 0;
  const blogRssRelPath = rssEnabled
    ? path.posix.join(outputPrefix || '', blogBaseSeg, 'feed.xml').replace(/^\/+/, '')
    : '';
  const blogRssHrefPath = rssEnabled ? `${blogBaseSeg}/feed.xml` : '';

  if (rssEnabled) {
    const escXml = (s: string) => String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
    let siteOrigin = String(config.url || 'https://example.com');
    while (siteOrigin.endsWith('/')) siteOrigin = siteOrigin.slice(0, -1);
    const baseClean = config.base ? String(config.base).split('/').filter(Boolean).join('/') : '';
    const basePart = baseClean ? '/' + baseClean : '';
    const prefixClean = outputPrefix ? String(outputPrefix).split('/').filter(Boolean).join('/') : '';
    const prefixPart = prefixClean ? '/' + prefixClean : '';
    const rootUrl = `${siteOrigin}${basePart}${prefixPart}`;
    const feedUrl = `${rootUrl}/${blogBaseSeg}/feed.xml`;
    const blogLink = `${rootUrl}/${blogBaseSeg}/`;
    const feedTitle = blogConfig.title || `${config.title || 'docmd'} Blog`;
    const feedDesc = blogConfig.description || config.plugins?.seo?.defaultDescription || `Latest articles from ${config.title || 'docmd'}`;
    const lastBuildDate = new Date(siteArticles[0]?.dateTs || Date.now()).toUTCString();

    const itemsXml = siteArticles.slice(0, 50).map((a) => {
      const cleanPath = String(a.path || '').replace(/^\/+/, '');
      const itemLink = `${rootUrl}/${cleanPath}${cleanPath.endsWith('/') ? '' : '/'}`;
      const pubDate = a.dateTs ? new Date(a.dateTs).toUTCString() : lastBuildDate;
      const cats = (a.tags || []).map((t: string) => `      <category>${escXml(t)}</category>`).join('\n');
      return [
        '    <item>',
        `      <title>${escXml(a.title)}</title>`,
        `      <link>${escXml(itemLink)}</link>`,
        `      <guid isPermaLink="true">${escXml(itemLink)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        a.excerpt || a.description ? `      <description>${escXml(a.excerpt || a.description)}</description>` : '',
        a.author ? `      <author>${escXml(a.author)}</author>` : '',
        cats,
        '    </item>'
      ].filter(Boolean).join('\n');
    }).join('\n');

    const rssXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
      '  <channel>',
      `    <title>${escXml(feedTitle)}</title>`,
      `    <link>${escXml(blogLink)}</link>`,
      `    <description>${escXml(feedDesc)}</description>`,
      `    <language>${escXml(config._activeLocale?.id || 'en')}</language>`,
      `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
      `    <atom:link href="${escXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
      itemsXml,
      '  </channel>',
      '</rss>',
      ''
    ].join('\n');

    const rssFilePath = path.join(outputDir, blogRssRelPath);
    await nativeFs.promises.mkdir(path.dirname(rssFilePath), { recursive: true });
    await nativeFs.promises.writeFile(rssFilePath, rssXml, 'utf8');
  }

  const writeQueue: { finalPath: string; html: string }[] = [];

  // Process pages in batches to allow concurrent hook execution (e.g. Git log calls)
  for (let i = 0; i < pages.length; i += BATCH_SIZE) {
    const batch = pages.slice(i, i + BATCH_SIZE);
    
    await Promise.all(batch.map(async (page) => {
      const finalPath = path.join(outputDir, page.outputPath);
      const fileDir = path.dirname(page.outputPath);
      let relativePathToRoot = path.relative(fileDir, '.');
      if (relativePathToRoot === '') relativePathToRoot = './';
      else relativePathToRoot += '/';
      relativePathToRoot = relativePathToRoot.replace(/\\/g, '/');

      // Canonical absolute site root (subpath deployment). The generator
      // owns this decision — templates never compute it themselves.
      //   root deploy            → '/'
      //   locale/version subpath → '/de/' or '/v1/'
      //   explicit `config.base` → '/my-repo/' (3rd-party deploys)
      let siteRootAbs = config.base || '/';
      if (siteRootAbs !== '/' && !siteRootAbs.endsWith('/')) siteRootAbs += '/';

      // Keep relativePathToRoot relative (e.g. '../', './') so all page assets and links are loaded relatively.
      // Do not overwrite with siteRootAbs.

      // Navigation Context
      let navPath = '/' + page.outputPath.replace(/\\/g, '/').replace(/\/index\.html$/, '').replace(/^index\.html$/, '');
      if (navPath === '/.') navPath = '/';
      
      // Strip outputPrefix (locale + version) from navPath so it matches navigation.json paths
      if (outputPrefix) {
        const prefixStr = '/' + outputPrefix.replace(/\/$/, '');
        if (navPath.startsWith(prefixStr + '/') || navPath === prefixStr) {
          navPath = navPath.substring(prefixStr.length) || '/';
        }
      }
      
      const { prevPage, nextPage } = findPageNeighbors(config.navigation, navPath);
      const breadcrumbs = config.layout?.breadcrumbs !== false ? findBreadcrumbs(config.navigation, navPath) : [];

      // Pre-compute page URLs for plugin consumption
      const pageUrls = computePageUrls(page.outputPath, config.url || '', config.base || '/');

      const urlContext = createUrlContext({
        relativePathToRoot,
        outputPrefix,
        offline: options.offline,
        base: siteRootAbs,
        siteUrl: config.url || '',
        pathname: pageUrls.pathname,
        projectPrefix: config._activePrefix || '/',
        workspaceProjects: config._workspace?.projects || [],
      });


      // Front the URL context with simple-relative asset + root-prefixed nav
      // helpers for build mode where <base> is emitted. In dev/offline these
      // fall back to page-depth-aware and empty so the same template renders
      // correctly across all three modes.
      const emitBaseTag = urlContext.emitBase;
      const assetBaseUrl = urlContext.assetBaseUrl;
      const navRootPrefix = emitBaseTag ? urlContext.base : '';

      const buildRelativeUrl = (href: string) => buildContextualUrl(href, urlContext);

      // Hydrate ::: blogs / ::: articles placeholders with real site article metadata
      if (page.htmlContent && page.htmlContent.includes('docmd-blogs-placeholder') && typeof (parser as any).hydrateBlogsPlaceholders === 'function') {
        const resolveBlogAsset = (src: string) => {
          if (!src || /^https?:\/\//i.test(src)) return src;
          if (src.startsWith('/')) return `${assetBaseUrl}${src.replace(/^\/+/, '')}`;
          return src;
        };
        page.htmlContent = (parser as any).hydrateBlogsPlaceholders(
          page.htmlContent,
          siteArticles,
          buildRelativeUrl,
          resolveBlogAsset
        );
      }

      // bind buildAbsoluteUrl to the current page context so version /
      // language / project switchers emit file://-safe relative URLs in
      // offline builds. In non-offline builds the bound helper is a no-op
      // pass-through to buildAbsoluteUrl (clean URLs preserved for SEO and
      // HTTP servers). Templates keep calling `buildAbsoluteUrl(...)` and
      // get correct behaviour automatically.
      const buildAbsoluteUrlContextual = (
        base: string,
        localePrefix: string,
        versionPrefix: string,
        pagePath: string
      ) => buildAbsoluteContextualUrl(base, localePrefix, versionPrefix, pagePath, urlContext);

      // Fix Neighbor Links
      const fixNeighbor = (node: any) => {
        if (!node) return null;
        return { ...node, url: buildRelativeUrl(node.path) };
      };

      // ── Phase 3A: Invoke onBeforeRender Hook ──
      // (Run BEFORE asset injection so plugins can mutate page.htmlContent /
      // page.frontmatter and the conditional asset filter sees the final state.)
      // D-M3: urlContext and config are now included in onBeforeRender
      // too, matching the shape onPageReady gets. This lets plugins
      // that need to build URLs or read global config do so from either
      // hook without checking which one they're in. The values are
      // shallow snapshots — mutating them does NOT affect other pages
      // or the global config.
      const pageContext = {
        frontmatter: page.frontmatter,
        outputPath: page.outputPath,
        sourcePath: page.sourcePath,
        urls: pageUrls,
        html: page.htmlContent,
        urlContext,
        config,
        breadcrumbs,
        localeId: config._activeLocale?.id,
        versionId: config._activeVersion?.id,
        relativePathToRoot,
      };

      if (hooks.onBeforeRender) {
        for (const fn of hooks.onBeforeRender) {
          await fn(pageContext);
        }
      }

      // Reflect any mutations from plugins
      page.htmlContent = pageContext.html;
      page.frontmatter = pageContext.frontmatter;

      // Evaluate conditional assets against the *final* page state. This is
      // what makes features like conditional mermaid loading work — a page
      // that doesn't render any `class="mermaid"` block never gets the
      // `init-mermaid.js` <script> (and therefore never fetches the ~500 KB
      // mermaid library from the CDN at runtime).
      const matchesCondition = (condition: any): boolean => {
        if (!condition || typeof condition !== 'object') return true;
        const fm = page.frontmatter || {};
        const html = page.htmlContent || '';

        if (condition.pageHtmlMatches != null) {
          const needles = Array.isArray(condition.pageHtmlMatches)
            ? condition.pageHtmlMatches
            : [condition.pageHtmlMatches];
          const anyHit = needles.some((n: string) => typeof n === 'string' && n.length > 0 && html.includes(n));
          if (!anyHit) return false;
        }
        if (condition.frontmatterHas != null) {
          if (typeof condition.frontmatterHas !== 'string') return false;
          if (!Object.prototype.hasOwnProperty.call(fm, condition.frontmatterHas)) return false;
        }
        return true;
      };

      const usedConditionalAssets: Set<ResolvedAsset> | undefined = (options as any)?._usedConditionalAssets;
      if (usedConditionalAssets && conditionalStaticAssets.length > 0) {
        for (const staticAsset of conditionalStaticAssets) {
          if (!usedConditionalAssets.has(staticAsset) && matchesCondition(staticAsset.condition)) {
            usedConditionalAssets.add(staticAsset);
          }
        }
      }

      const renderAssetList = (entries: AssetEntry[]) =>
        entries
          .filter(e => {
            const matched = matchesCondition(e.condition);
            if (matched && e.condition && e.assetRef && usedConditionalAssets) {
              usedConditionalAssets.add(e.assetRef);
            }
            return matched;
          })
          .map(e => e.gen(assetBaseUrl))
          .join('\n');

      const assetHeadHtml = renderAssetList(assetTags.head);
      const assetBodyHtml = renderAssetList(assetTags.body);

      const headInjections = await Promise.all(hooks.injectHead.map((fn: any) => fn(config, pageContext, relativePathToRoot)));
      const bodyInjections = await Promise.all(hooks.injectBody.map((fn: any) => fn(config, pageContext, relativePathToRoot)));

      // Phase 1.B (T-S7): the framework does NOT auto-sanitize plugin output.
      // Plugins are npm-installed and audited per the trust model
      // (DEVELOPMENT-BENCHMARK.md §S4). The `sanitizeHeadInjection` helper
      // is exported from @docmd/utils and is available for plugins that want
      // to sanitise their own output, but the framework does not impose it.
      // Auto-sanitisation breaks legitimate scripts (e.g. Google Analytics'
      // self-closing <script src=...></script> tag) because no regex can
      // reliably distinguish a trusted analytics script from a malicious one.
      const rssHeadLink = rssEnabled
        ? `<link rel="alternate" type="application/rss+xml" title="${String(blogConfig.title || `${config.title || 'docmd'} Blog`).replace(/"/g, '&quot;')}" href="${siteRootAbs}${blogRssRelPath}">`
        : '';
      const fullHeadHtml = [
        headInjections.join('\n'),
        assetHeadHtml,
        customPaletteStyleTag,
        rssHeadLink,
        generateHreflangTags(config, page.outputPath)
      ].join('\n');

      const fullBodyHtml = [
        assetBodyHtml,
        bodyInjections.join('\n')
      ].join('\n');

      // Source file path relative to srcDir
      const sourceRelative = path.relative(process.cwd(), page.sourcePath).replace(/\\/g, '/');

      // Compute edit URL from git plugin config (preferred) or legacy config.editLink
      let editUrl = null;
      const editLinkText = config.plugins?.git?.editLinkText || config.editLink?.text || t('editThisPage');
      const gitPluginConfig = config.plugins?.git;

      if (gitPluginConfig?.repo && gitPluginConfig?.editLink !== false) {
        // Git plugin config (modern approach)
        const gitRoot = getGitRoot();
        const editRelative = gitRoot
          ? path.relative(gitRoot, page.sourcePath).replace(/\\/g, '/')
          : sourceRelative;
        const repo = gitPluginConfig.repo.replace(/\/$/, '');
        const branch = gitPluginConfig.branch || 'main';
        const editPath = gitPluginConfig.editPath || 'edit';
        editUrl = `${repo}/${editPath}/${branch}/${editRelative}`;
      } else if (config.editLink?.enabled && config.editLink?.baseUrl) {
        // Legacy fallback
        const cleanBase = config.editLink.baseUrl.replace(/\/$/, '');
        const gitRoot = getGitRoot();
        const editRelative = gitRoot
          ? path.relative(gitRoot, page.sourcePath).replace(/\\/g, '/')
          : path.relative(path.resolve(process.cwd(), config.src || '.'), page.sourcePath).replace(/\\/g, '/');
        editUrl = `${cleanBase}/${editRelative}`;
      }

      // Navigation HTML
      const navigationHtml = await parser.renderTemplateAsync(templates.navigation, {
        config,
        navItems: config.navigation,
        currentPagePath: navPath,
        relativePathToRoot,
        outputPrefix,
        isOfflineMode: options.offline,
        buildRelativeUrl,
        t
      }, { filename: ui.getTemplatePath('navigation') });

      // Render Full Page
      // Template selection (new in 0.8.7): resolveTemplate() honours
      //   frontmatter.template > config.templates[glob] > config.theme.template > default
      // and falls back to the default layout if the resolved file is missing.
      // blank / noStyle pages (no chrome) use templates.noStyle.
      const pageLayout = normalizePageLayout(page.frontmatter);
      const readingTime = Number(page.frontmatter.readingTime) || computeReadingTime(page.rawMarkdown || '');
      let templateString = templates.layout;
      let resolvedTemplateInfo: any = null;
      if (pageLayout === 'blank') {
        templateString = templates.noStyle;
      } else {
        try {
          const resolved = resolveTemplate({
            type: 'layout',
            pagePath: page.outputPath,
            frontmatter: page.frontmatter,
            config,
            localeId: config._activeLocale?.id,
            versionId: config._activeVersion?.id,
          });
          if (resolved && resolved.templatePath) {
            templateString = await nativeFs.promises.readFile(resolved.templatePath, 'utf8');
            resolvedTemplateInfo = resolved;
          }
        } catch (e: any) {
          TUI.warn(`Template resolver failed for "${page.outputPath}" — falling back to default. ${e.message}`);
        }
      }
      const fullTitle = resolveTitle(
        page.frontmatter.title,
        config.title,
        config,
        page.frontmatter
      );
      const titleSeparator = resolveTitleSeparator(config, page.frontmatter);
      const titleAppend = resolveTitleAppend(config, page.frontmatter);
      const pageVariables = variableRegistry ? variableRegistry.getClientVariables({
        pageTitle: page.frontmatter.title,
        pageSlug: pageUrls.pathname,
        pagePath: page.outputPath,
        frontmatter: page.frontmatter
      }) : {};

      // For layout: article pages, wire prevPage / nextPage to chronological blog post order
      // (newer -> older) instead of docs navigation.json siblings, and cap the left rail list
      // to config.blog.railLimit (default 12) so large blogs never bloat HTML pages.
      let resolvedPrevPage = fixNeighbor(prevPage);
      let resolvedNextPage = fixNeighbor(nextPage);
      const railLimit = Math.max(1, Number(blogConfig.railLimit) || 12);
      const curArticleIdx = pageLayout === 'article' ? siteArticles.findIndex((a) => a.path === navPath) : -1;
      let articleListForTemplate: Array<{ title: string; path: string; url: string; isActive: boolean }> = [];
      if (pageLayout === 'article') {
        let slice = siteArticles.slice(0, railLimit);
        if (curArticleIdx >= railLimit) {
          slice = [...siteArticles.slice(0, Math.max(1, railLimit - 1)), siteArticles[curArticleIdx]];
        }
        articleListForTemplate = slice.map((a) => ({
          title: a.title,
          path: a.path,
          url: buildRelativeUrl(a.path),
          isActive: a.path === navPath,
        }));
        if (curArticleIdx !== -1) {
          const newer = curArticleIdx > 0 ? siteArticles[curArticleIdx - 1] : null;
          const older = curArticleIdx < siteArticles.length - 1 ? siteArticles[curArticleIdx + 1] : null;
          resolvedPrevPage = newer ? { title: newer.title, path: newer.path, url: buildRelativeUrl(newer.path) } : null;
          resolvedNextPage = older ? { title: older.title, path: older.path, url: buildRelativeUrl(older.path) } : null;
        } else {
          resolvedPrevPage = null;
          resolvedNextPage = null;
        }
      }

      let fullHtml = await parser.renderTemplateAsync(templateString, {
        content: page.htmlContent,
        rawMarkdown: page.rawMarkdown || '',
        frontmatter: page.frontmatter,
        pageLayout,
        readingTime,
        siteArticles: articleListForTemplate,
        totalArticlesCount: siteArticles.length,
        blogRssPath: blogRssHrefPath,
        blogRssRelPath,
        canonicalUrl: pageUrls.canonical || pageUrls.pathname,
        headings: page.headings,
        config,
        buildHash,
        coreVersion: coreVersion || CORE_VERSION,
        pageVariables,
        siteTitle: config.title,
        pageTitle: page.frontmatter.title,
        fullTitle,
        titleSeparator,
        titleAppend,
        description: page.frontmatter.description || '',
        appearance: config.theme?.appearance || config.theme?.defaultMode || 'system',
        defaultMode: config.theme?.appearance || config.theme?.defaultMode || 'system',
        relativePathToRoot,
        isOfflineMode: options.offline,
        buildRelativeUrl,
        assetBaseUrl,
        emitBaseTag,
        navRootPrefix,
        navigationHtml,
        prevPage: resolvedPrevPage,
        nextPage: resolvedNextPage,
        logo: config.logo,
        theme: config.theme,

        headerConfig: config.header,
        sidebarConfig: config.sidebar,
        footerConfig: config.footer,
        menubarConfig: config.menubar,
        optionsMenu: config.optionsMenu,

        customCssFiles: config.theme.customCss || [],
        customJsFiles: config.customJs || [],

        pluginHeadScriptsHtml: fullHeadHtml,
        pluginBodyScriptsHtml: fullBodyHtml,

        faviconLinkHtml: config.favicon 
          ? `<link id="site-favicon" rel="icon" href="${assetBaseUrl}${config.favicon.replace(/^\//, '')}?v=${buildHash}">`
          : `<link id="site-favicon" rel="icon" href="${assetBaseUrl}assets/favicon.ico?v=${buildHash}">`,
        themeInitScript,
        footerHtml,
        isActivePage: page.htmlContent && page.htmlContent.trim().length > 0,
        editUrl,
        editLinkText,
        breadcrumbs,
        sourceFile: sourceRelative,
        activeLocale: config._activeLocale || null,
        allLocales: config._allLocales || null,
        builtLocales: config._builtLocales ? [...config._builtLocales] : null,
        defaultLocale: config._defaultLocale || null,
        i18nInPlace: config.i18n?.inPlace || false,
        i18nStringMode: config.i18n?.stringMode || false,
        localePrefix: config._localeOutputPrefix || '',
        currentPagePath: navPath,
        outputPrefix,
        siteRootAbs,
        t,
        // the bound contextual variant produces file://-safe relative
        // URLs in offline mode (so version/language/project switcher links
        // resolve correctly from disk), and clean absolute URLs otherwise.
        buildAbsoluteUrl: buildAbsoluteUrlContextual,
        sanitizeUrl,
        workspace: config._workspace,
        themeCssLinkHtml: '',
        metaTagsHtml: '',
        pluginStylesHtml: '',
        // New in 0.8.7: resolved template metadata, available to the
        // template if it needs to know which template handled this page.
        _template: resolvedTemplateInfo,
      }, { filename: ui.getTemplatePath('layout') });

      const pageObj = {
        html: fullHtml,
        frontmatter: page.frontmatter,
        outputPath: page.outputPath,
        sourcePath: page.sourcePath,
        urls: pageUrls,
        urlContext,
        config
      };

      for (const fn of hooks.onPageReady) {
        await fn(pageObj);
      }

      fullHtml = pageObj.html;

      // ── Centralised <base href> enforcement (single source of truth) ──
      // The generator is the ONLY authority for the <base> tag. Templates
      // must not emit one themselves — anything they emit will be stripped
      // here and replaced with the canonical one computed from
      // (siteRootAbs, isOfflineMode). This way old templates, third-party
      // templates, and the default template all produce identical <base>
      // behaviour without any per-template logic to drift.
      //
      // Emit rules:
      //   isOfflineMode=true                          → no <base> (file://)
      //   siteRootAbs === '/'   (root deploy)         → no <base>
      //   siteRootAbs !== '/'   (subpath deploy)      → <base href="siteRootAbs">
      fullHtml = normaliseBaseTag(fullHtml, !!options.offline, siteRootAbs);

      // ── Centralised SPA shell boundary token (single source of truth) ──
      // Encodes the project base, active template, version, locale/dir, and
      // structural shell config into a compact meta tag. docmd-main.js compares
      // this token BEFORE mutating history/CSS/DOM so same-scope links do
      // instant SPA swaps while cross-project, cross-version, cross-locale, or
      // cross-template links hand off cleanly to a native browser navigation
      // with zero per-link hardcoding.
      // All standard layouts (`doc`, `reference`, `article`, `landing`) within the
      // same template, project, version, and locale share one SPA shell scope so
      // navigating across layouts is always an instant cached SPA swap instead of
      // a full reload that wipes pageCache. Only `blank` (`noStyle: true`), cross-
      // template, cross-project, cross-version, or cross-locale boundaries reload.
      const spaTemplateKey = pageLayout === 'blank'
        ? 'no-style'
        : `${resolvedTemplateInfo?.pluginName
          || resolvedTemplateInfo?.name
          || (resolvedTemplateInfo?.source === 'frontmatter' && resolvedTemplateInfo?.templatePath
            ? `custom:${sha256String(resolvedTemplateInfo.templatePath).slice(0, 8)}`
            : 'default')}:shell`;
      const spaVersionId = config._activeVersion?.id || '';
      const spaLocaleId = config._activeLocale?.id || '';
      const spaDir = config._activeLocale?.dir || (config.i18n?.rtl ? 'rtl' : 'ltr');
      const spaShellHash = sha256String(JSON.stringify({
        palette: paletteName,
        font: fontPreset,
        footerStyle: config.footer?.style || 'minimal',
        menubar: !!config.menubar?.enabled,
        sidebar: config.sidebar?.enabled !== false,
        customCss: config.theme?.customCss || [],
        customJs: config.customJs || [],
      })).slice(0, 8);
      const spaScope = `${siteRootAbs}|${spaTemplateKey}|${spaVersionId}|${spaLocaleId}:${spaDir}|${spaShellHash}`;
      const escapedSpaScope = spaScope.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      fullHtml = fullHtml.replace(/<meta\s+name=["']docmd-spa-scope["'][^>]*>\s*/gi, '');
      if (/<head(?:\s[^>]*)?>/i.test(fullHtml)) {
        fullHtml = fullHtml.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}\n  <meta name="docmd-spa-scope" content="${escapedSpaScope}">`);
      }

      // Inject data-palette and data-font onto <html> so every template (default,
      // classic, summer, and third-party) gets instant palette/font support automatically.
      const htmlDataAttrs: string[] = [];
      if (paletteName && paletteName !== 'default' && paletteName !== 'none' && paletteName !== 'custom') {
        htmlDataAttrs.push(`data-palette="${paletteName.replace(/[^a-z0-9_-]/g, '')}"`);
      }
      if (fontPreset && fontPreset !== 'default') {
        htmlDataAttrs.push(`data-font="${fontPreset.replace(/[^a-z0-9_-]/g, '')}"`);
      }
      if (htmlDataAttrs.length > 0) {
        fullHtml = fullHtml.replace(/<html\b([^>]*)>/i, (match, attrs) => {
          const filtered = htmlDataAttrs.filter(a => !attrs.includes(a.split('=')[0] + '='));
          return filtered.length ? `<html${attrs} ${filtered.join(' ')}>` : match;
        });
      }

      if (config.minify !== false && !options?.isDev) {
        fullHtml = trimHtmlIndentation(fullHtml);
      }

      // Queue the write
      writeQueue.push({ finalPath, html: fullHtml });
      (page as any).urls = pageUrls;
    }));
  }

  // --- 4. Parallel file writes ───────────────────────────────────
  // Write all rendered HTML files in batches for maximum I/O throughput
  for (let i = 0; i < writeQueue.length; i += WRITE_BATCH_SIZE) {
    const writeBatch = writeQueue.slice(i, i + WRITE_BATCH_SIZE);
    await Promise.all(
      writeBatch.map(async ({ finalPath, html }) => {
        await fs.ensureDir(path.dirname(finalPath));
        await nativeFs.promises.writeFile(finalPath, html);
      })
    );
  }

  return pages;
}