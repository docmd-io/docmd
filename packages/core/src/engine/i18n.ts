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
import { TUI } from '@docmd/tui';
import nativeFs from 'fs';
import { fsUtils as fs } from '@docmd/utils';
import { renderPages } from './generator.js';
import { buildVersions, filterGhostVersions } from './versioning.js';
import { sanitizeUrl } from '@docmd/parser';
import { findFilesRecursive } from './assets.js';
import { normalizeBannerItem, VALID_BANNER_POSITIONS } from '../utils/config-schema.js';
import type { ResolvedAsset } from '@docmd/api';

/**
 * Pre-count total pages across all locale × version passes.
 * Fast scan (just directory walks, no file reads) so the progress bar
 * knows the exact denominator from the very first page.
 */
export async function preCountPages(config: any, CWD: string, targetFiles?: string[] | null): Promise<number> {
  if (targetFiles && targetFiles.length > 0) return targetFiles.length;
  const locales = getLocales(config);
  const isStringMode = config.i18n?.stringMode === true;
  let total = 0;

  for (const locale of locales) {
    const localeId = locale ? locale.id : null;
    const isDefault = localeId ? localeId === config.i18n.default : false;
    if (isStringMode && localeId && !isDefault) continue;

    const localeConfig = createLocaleConfig(config, locale);
    const versions = localeConfig.versions?.all?.length > 0
      ? localeConfig.versions.all
      : [null];

    for (const v of versions) {
      const baseSrcDir = v
        ? path.resolve(CWD, v.dir)
        : path.resolve(CWD, localeConfig.src);

      const localeSrcDir = resolveLocaleSrcDir(baseSrcDir, localeConfig);
      const fallbackSrcDir = resolveFallbackSrcDir(baseSrcDir, localeConfig);

      // Match the skip logic from buildVersions (line 164-169) and buildLocales (line 271-274):
      // If the locale-specific dir doesn't exist, only the default locale processes.
      if (!nativeFs.existsSync(localeSrcDir)) {
        if (!isDefault && localeId) continue; // non-default locale: skip
        // Default locale: try the base dir directly (old versions without locale dirs)
        if (v && nativeFs.existsSync(baseSrcDir)) {
          const files = await findFilesRecursive(baseSrcDir, ['.md', '.markdown', '.mdx', '.ejs'], config.exclude);
          total += files.length;
        }
        continue;
      }

      // Scan fallback dir when set (non-default locale uses default locale as canonical list)
      const scanDir = fallbackSrcDir || localeSrcDir;
      if (!nativeFs.existsSync(scanDir)) continue;

      const files = await findFilesRecursive(scanDir, ['.md', '.markdown', '.mdx', '.ejs'], config.exclude);
      total += files.length;
    }
  }

  return total;
}

/**
 * Prepare locale context to inject into config for a build pass.
 * When locale is null (i18n disabled), returns the config unchanged.
 *
 * Design: every locale lives in its own subdirectory inside the src dir:
 *   docs/en/   docs/hi/   docs/zh/
 *
 * The default locale renders at root (no URL prefix),
 * non-default locales render at /{locale}/.
 * Fallback: if a page doesn't exist in a non-default locale dir,
 * the engine falls back to the default locale's version of that page.
 */
export function createLocaleConfig(config: any, locale: any): any {
  if (!locale) return config;
  const isDefault = locale.id === config.i18n.default;

  const localeLayout = config.layout ? { ...config.layout } : {};
  const locBanners = locale.banners || locale.banner || locale.layout?.banners || locale.layout?.banner;
  if (locBanners) {
    const mergedBanners = { ...(localeLayout.banners || {}) };
    if (Array.isArray(locBanners)) {
      for (const item of locBanners) {
        const norm = normalizeBannerItem(item, 'top');
        if (norm && VALID_BANNER_POSITIONS.has(norm.position)) {
          mergedBanners[norm.position] = norm;
        }
      }
    } else if (typeof locBanners === 'object') {
      if (locBanners.content || locBanners.html || locBanners.image || locBanners.link) {
        const norm = normalizeBannerItem(locBanners, locBanners.position || 'top');
        if (norm && VALID_BANNER_POSITIONS.has(norm.position)) {
          mergedBanners[norm.position] = norm;
        }
      } else {
        for (const [posKey, item] of Object.entries(locBanners)) {
          if (VALID_BANNER_POSITIONS.has(posKey)) {
            const norm = normalizeBannerItem(item, posKey);
            if (norm) mergedBanners[posKey] = norm;
          }
        }
      }
    } else if (typeof locBanners === 'string') {
      const norm = normalizeBannerItem(locBanners, 'top');
      if (norm) mergedBanners[norm.position] = norm;
    }
    localeLayout.banners = mergedBanners;
    localeLayout.banner = mergedBanners['top'] || null;
  }

  return {
    ...config,
    layout: localeLayout,
    _activeLocale: locale,
    _allLocales: config.i18n.locales,
    _defaultLocale: config.i18n.default,
    _localeOutputPrefix: isDefault ? '' : locale.id + '/'
  };
}

/**
 * Resolve the source directory for a given locale.
 * When i18n is enabled with directory mode, each locale gets its own subdirectory: {baseSrcDir}/{localeId}/
 * When stringMode is enabled, all locales use the same root source directory.
 * When i18n is disabled, returns baseSrcDir unchanged.
 */
export function resolveLocaleSrcDir(baseSrcDir: string, config: any): string {
  if (!config._activeLocale) return baseSrcDir;
  if (config.i18n?.stringMode) return baseSrcDir;
  return path.join(baseSrcDir, config._activeLocale.id);
}

/**
 * Resolve the fallback source directory (the default locale's dir).
 * Used when a non-default locale is missing a page - falls back to the default locale.
 * Returns null if current locale IS the default (no fallback needed).
 * Returns null in stringMode (all locales share the same source).
 */
export function resolveFallbackSrcDir(baseSrcDir: string, config: any): string | null {
  if (!config._activeLocale || !config._defaultLocale) return null;
  if (config.i18n?.stringMode) return null;
  if (config._activeLocale.id === config._defaultLocale) return null;
  return path.join(baseSrcDir, config._defaultLocale);
}

/**
 * Get the list of locales to iterate over.
 * Returns [null] when i18n is disabled (single pass, no locale prefix).
 */
export function getLocales(config: any): any[] {
  return config.i18n && config.i18n.locales ? config.i18n.locales : [null];
}

/**
 * Build all locales - the outer loop of the build pipeline.
 * For each locale, runs the versioning loop (or standard build) inside it.
 *
 * The default locale builds directly into rootOutputDir (no prefix).
 * Non-default locales build into rootOutputDir/{locale}/.
 */
export async function buildLocales({
  config,
  rootOutputDir,
  hooks,
  buildHash,
  options,
  CWD,
  onProgress,
  targetFiles,
  coreVersion,
  resolvedAssets
}: {
  config: any;
  rootOutputDir: string;
  hooks: any;
  buildHash: string;
  options: any;
  CWD: string;
  onProgress?: (current: number, total: number) => void;
  targetFiles?: string[];
  coreVersion?: string;
  resolvedAssets: readonly ResolvedAsset[];
}): Promise<any[]> {
  const allGeneratedPages = [];

  // Filter ghost versions once before any locale pass
  await filterGhostVersions(config, CWD, options.isDev);

  const locales = getLocales(config);
  const isStringMode = config.i18n?.stringMode === true;

  // Pre-scan which locale directories actually exist so the language switcher
  // can disable unavailable locales during rendering (before pages are built).
  // The default locale is always "available" since it renders at root.
  if (config.i18n && config.i18n.locales) {
    const baseSrcDir = path.resolve(CWD, config.src);
    const availableLocaleIds = new Set<string>();
    
    for (const loc of config.i18n.locales) {
      if (loc.id === config.i18n.default) {
        availableLocaleIds.add(loc.id);
        continue;
      }
      if (isStringMode) {
        // stringMode: all locales are available (they clone the default)
        availableLocaleIds.add(loc.id);
        continue;
      }
      
      // Check for locale directory - handle both versioned and non-versioned structures
      // Non-versioned: baseSrcDir/{localeId}/
      // Versioned: baseSrcDir/{versionDir}/{localeId}/
      const locDir = path.join(baseSrcDir, loc.id);
      if (nativeFs.existsSync(locDir)) {
        availableLocaleIds.add(loc.id);
        continue;
      }
      
      // Check versioned structure: look in the current version's directory
      if (config.versions?.all?.length > 0) {
        const currentVersion = config.versions.all.find((v: any) => v.id === config.versions.current);
        if (currentVersion) {
          const versionedLocDir = path.join(baseSrcDir, currentVersion.dir, loc.id);
          if (nativeFs.existsSync(versionedLocDir)) {
            availableLocaleIds.add(loc.id);
          }
        }
      }
    }
    config._builtLocales = availableLocaleIds;
  }

  // In stringMode, build the default locale first (or single pass),
  // apply default-locale string overrides + [data-lang] route links,
  // then clone its output with server-side string & route replacements for other locales.
  let defaultPassPages: any[] | null = null;
  let stringModeKnownRoutes: Set<string> = new Set(['/']);

  for (const locale of locales) {
    const localeId = locale ? locale.id : null;
    const isDefault = localeId ? localeId === config.i18n.default : false;
    const localeConfig = createLocaleConfig(config, locale);
    
    // We pass the rootOutputDir so that path.rel() accurately maps back to root.
    // The nesting is handled purely by the string pathPrefix.
    const pathPrefix = (localeId && !isDefault) ? localeId + '/' : '';

    if (isStringMode && localeId && !isDefault) {
      // stringMode: clone default locale output with string replacements
      if (!defaultPassPages) {
        TUI.warn(`stringMode: no default locale pages to clone for ${localeId}. Skipping...`);
        continue;
      }

      const assetsDir = config.assets || 'assets';
      const strings = await loadStringModeTranslations(CWD, assetsDir, localeId);
      const localeDir = locale?.dir || 'ltr';

      if (Object.keys(strings).length === 0) {
        TUI.warn(`No string translations found for ${localeId} (assets/i18n/${localeId}.json). Rendering default language.`);
      }

      const allLocaleIds = (config.i18n?.locales || []).map((l: any) => l.id);

      for (const page of defaultPassPages) {
        const defaultOutputPath = path.join(rootOutputDir, page.outputPath);
        if (!nativeFs.existsSync(defaultOutputPath)) continue;

        const defaultHtml = await nativeFs.promises.readFile(defaultOutputPath, 'utf8');
        const translatedHtml = applyStringModeReplacements(defaultHtml, strings, localeId, localeDir, {
          defaultLocale: config.i18n.default,
          allLocaleIds,
          pageOutputPath: page.outputPath,
          knownRoutes: stringModeKnownRoutes,
          base: config.base,
          siteUrl: config.url
        });

        const localeOutputPath = path.join(rootOutputDir, pathPrefix, page.outputPath);
        await fs.ensureDir(path.dirname(localeOutputPath));
        await nativeFs.promises.writeFile(localeOutputPath, translatedHtml);

        allGeneratedPages.push({ ...page, outputPath: pathPrefix + page.outputPath });
      }
      continue;
    }

    if (localeConfig.versions?.all?.length > 0) {
      // Versioned build within this locale
      const pages = await buildVersions({
        config: localeConfig,
        outputDir: rootOutputDir,
        hooks,
        buildHash,
        options,
        CWD,
        pathPrefix,
        onProgress,
        targetFiles,
        coreVersion,
        resolvedAssets
      });
      allGeneratedPages.push(...pages);
      if (isStringMode && (isDefault || !localeId)) {
        defaultPassPages = pages;
        stringModeKnownRoutes = await finalizeDefaultStringModePass({
          CWD,
          config,
          locale,
          localeId,
          pages,
          rootOutputDir
        });
      }

    } else {
      // Standard build (no versioning) within this locale
      const baseSrcDir = path.resolve(CWD, localeConfig.src);
      const localeSrcDir = resolveLocaleSrcDir(baseSrcDir, localeConfig);
      const fallbackSrcDir = resolveFallbackSrcDir(baseSrcDir, localeConfig);

      // The locale dir must exist (or fall back to base when no i18n)
      if (!await fs.exists(localeSrcDir)) {
        if (localeConfig._activeLocale && !isStringMode) {
          TUI.warn(`Locale directory missing: ${localeSrcDir}. Skipping ${localeConfig._activeLocale.id}...`);
          continue;
        } else if (!localeConfig._activeLocale) {
          throw new Error(`Source directory not found: ${localeSrcDir}`);
        }
      }

      const pages = await renderPages({
        config: localeConfig,
        srcDir: localeSrcDir,
        fallbackSrcDir,
        outputDir: rootOutputDir,
        hooks,
        buildHash,
        options,
        outputPrefix: pathPrefix,
        onProgress,
        targetFiles,
        coreVersion,
        resolvedAssets
      });
      allGeneratedPages.push(...pages);
      if (isStringMode && (isDefault || !localeId)) {
        defaultPassPages = pages;
        stringModeKnownRoutes = await finalizeDefaultStringModePass({
          CWD,
          config,
          locale,
          localeId,
          pages,
          rootOutputDir
        });
      }
    }
  }

  return allGeneratedPages;
}

/**
 * Generate the root redirect page for i18n sites.
 *
 * Since the default locale now renders at root, the redirect is only needed
 * if the user's browser locale matches a non-default locale. The redirect
 * page is written as a lightweight JS snippet that checks localStorage →
 * navigator.language; if it matches a non-default locale, it redirects.
 * Otherwise, the root content (default locale) is already there.
 *
 * Note: This is now a no-op because the default locale is at root.
 * Users browsing to / get the default locale directly. The language
 * switcher handles navigation to non-default locales.
 */
export async function generateLocaleRedirect(config: any, _rootOutputDir: string): Promise<void> {
  // Default locale is at root - no redirect needed.
  // The language switcher provides navigation to /hi/, /zh/, etc.
  if (!config.i18n?.locales) return;
  return;
}

/**
 * Generate hreflang link tags for a page across all locales.
 * Used by the generator to inject into <head>.
 *
 * Default locale pages are at root (no prefix).
 * Non-default locale pages are at /{locale}/path.
 */
export function generateHreflangTags(config: any, pageOutputPath: string): string {
  if (!config._allLocales) return '';

  const base = config.base && config.base !== '/' ? config.base.replace(/\/$/, '') : '';
  let pagePath = pageOutputPath.replace(/index\.html$/, '').replace(/\\/g, '/');
  
  // Strip the current locale prefix from pagePath if present.
  // pageOutputPath may be "hi/guide/index.html" - we need just "guide/".
  const defaultLocale = config._defaultLocale;
  for (const loc of config._allLocales) {
    if (loc.id !== defaultLocale && pagePath.startsWith(loc.id + '/')) {
      pagePath = pagePath.slice(loc.id.length + 1);
      break;
    }
  }

  return config._allLocales.map((loc: any) => {
    const isDefault = loc.id === config._defaultLocale;
    // Default locale → root path, non-default → /{locale}/path
    // Use sanitizeUrl to ensure no double slashes
    const href = sanitizeUrl(isDefault
      ? `${base}/${pagePath}`
      : `${base}/${loc.id}/${pagePath}`);
    let tags = `<link rel="alternate" hreflang="${loc.id}" href="${href}">`;
    if (isDefault) {
      tags += `\n<link rel="alternate" hreflang="x-default" href="${href}">`;
    }
    return tags;
  }).join('\n');
}

/**
 * Load string-mode translations from assets/i18n/{localeId}.json.
 * Returns an empty object if the file doesn't exist (graceful fallback).
 */
export async function loadStringModeTranslations(
  CWD: string, 
  assetsDir: string, 
  localeId: string
): Promise<Record<string, string>> {
  const filePath = path.join(CWD, assetsDir, 'i18n', `${localeId}.json`);
  try {
    if (nativeFs.existsSync(filePath)) {
      const raw = await nativeFs.promises.readFile(filePath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e: any) {
    TUI.warn(`Failed to load string-mode translations: ${filePath} - ${e.message}`);
  }
  return {};
}

const HTML_VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

const cachedRoutesByOutput = new Map<string, Set<string>>();

function outputPathToCleanRoute(outputPath: string): string {
  const norm = outputPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (norm === '' || norm === 'index.html' || norm === '404.html') return '/';
  if (norm.endsWith('/index.html')) {
    return '/' + norm.slice(0, -'index.html'.length);
  }
  return '/' + norm;
}

function collectKnownStringModeRoutes(rootOutputDir: string, pages: any[]): Set<string> {
  const prev = cachedRoutesByOutput.get(rootOutputDir) || new Set<string>(['/']);
  for (const p of pages) {
    if (p && typeof p.outputPath === 'string' && p.outputPath !== '404.html') {
      prev.add(outputPathToCleanRoute(p.outputPath));
    }
  }
  cachedRoutesByOutput.set(rootOutputDir, prev);
  return prev;
}

async function finalizeDefaultStringModePass({
  CWD,
  config,
  locale,
  localeId,
  pages,
  rootOutputDir
}: {
  CWD: string;
  config: any;
  locale: any;
  localeId: string | null;
  pages: any[];
  rootOutputDir: string;
}): Promise<Set<string>> {
  const knownRoutes = collectKnownStringModeRoutes(rootOutputDir, pages);
  if (!localeId) return knownRoutes;

  const assetsDir = config.assets || 'assets';
  const defaultStrings = await loadStringModeTranslations(CWD, assetsDir, localeId);
  const allLocaleIds = (config.i18n?.locales || []).map((l: any) => l.id);
  const defaultDir = locale?.dir || 'ltr';

  for (const page of pages) {
    const defaultOutputPath = path.join(rootOutputDir, page.outputPath);
    if (!nativeFs.existsSync(defaultOutputPath)) continue;
    const rawHtml = await nativeFs.promises.readFile(defaultOutputPath, 'utf8');
    const normalizedHtml = applyStringModeReplacements(rawHtml, defaultStrings, localeId, defaultDir, {
      defaultLocale: config.i18n.default,
      allLocaleIds,
      pageOutputPath: page.outputPath,
      knownRoutes,
      base: config.base
    });
    if (normalizedHtml !== rawHtml) {
      await nativeFs.promises.writeFile(defaultOutputPath, normalizedHtml);
    }
  }

  return knownRoutes;
}

/**
 * Depth-balanced HTML element replacement for `data-i18n` and `data-i18n-html`.
 * Properly tracks nested tags of the same tag name (e.g. `<div>...<div>...</div>...</div>`)
 * and ignores inner child closing tags (e.g. `</span>`, `</a>`, `<br>`) so content is never truncated or duplicated.
 */
function replaceI18nElements(html: string, strings: Record<string, string>): string {
  const openTagRe = /<([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*?\sdata-i18n(?:-html)?=(["'])([^"']+)\3[^>]*)>/g;
  let result = '';
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = openTagRe.exec(html)) !== null) {
    if (match.index < cursor) continue;

    const fullOpenTag = match[0];
    const tagName = match[1];
    const key = match[4];
    const openStart = match.index;
    const openEnd = openStart + fullOpenTag.length;

    result += html.slice(cursor, openStart);

    if (fullOpenTag.endsWith('/>') || HTML_VOID_TAGS.has(tagName.toLowerCase())) {
      result += fullOpenTag;
      cursor = openEnd;
      openTagRe.lastIndex = cursor;
      continue;
    }

    // Scan forward for the depth-balanced matching `</tagName>`
    const tagScanRe = new RegExp(`<(/?)${tagName}\\b([^>]*)>`, 'gi');
    tagScanRe.lastIndex = openEnd;
    let depth = 1;
    let closeStart = -1;
    let closeEnd = -1;
    let closeTagRaw = '';
    let scanMatch: RegExpExecArray | null;

    while ((scanMatch = tagScanRe.exec(html)) !== null) {
      const isClosing = scanMatch[1] === '/';
      const restAttrs = scanMatch[2] || '';
      if (isClosing) {
        depth--;
        if (depth === 0) {
          closeStart = scanMatch.index;
          closeEnd = scanMatch.index + scanMatch[0].length;
          closeTagRaw = scanMatch[0];
          break;
        }
      } else if (!restAttrs.trimEnd().endsWith('/')) {
        depth++;
      }
    }

    if (closeStart === -1) {
      result += fullOpenTag;
      cursor = openEnd;
      openTagRe.lastIndex = cursor;
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(strings, key)) {
      result += fullOpenTag + strings[key] + closeTagRaw;
    } else {
      const inner = html.slice(openEnd, closeStart);
      const processedInner = inner.includes('data-i18n') ? replaceI18nElements(inner, strings) : inner;
      result += fullOpenTag + processedInner + closeTagRaw;
    }

    cursor = closeEnd;
    openTagRe.lastIndex = cursor;
  }

  result += html.slice(cursor);
  return result;
}

export interface StringModeRouteOptions {
  defaultLocale?: string;
  allLocaleIds?: string[];
  pageOutputPath?: string;
  knownRoutes?: Set<string>;
  base?: string;
  siteUrl?: string;
}

/**
 * Apply server-side string and route replacement on rendered HTML.
 * Resolves depth-balanced `data-i18n`, `data-i18n-html`, and `data-i18n-{attr}` attributes,
 * updates `[data-lang]` language switcher links/active state, and localises internal page routes.
 */
export function applyStringModeReplacements(
  html: string,
  strings: Record<string, string>,
  localeId: string,
  localeDir?: string,
  routeOpts?: StringModeRouteOptions
): string {
  const hasStrings = Boolean(strings && Object.keys(strings).length > 0);

  if (hasStrings) {
    // 1 & 2. Depth-balanced data-i18n & data-i18n-html element replacement
    html = replaceI18nElements(html, strings);

    // 3. data-i18n-{attr}="key" → replace (or add) each target attribute value on the element
    html = html.replace(/<[a-zA-Z][a-zA-Z0-9:-]*\b[^>]*\sdata-i18n-(?!html\b)[^>]*>/g, (fullTag) => {
      const attrMatches = [...fullTag.matchAll(/\sdata-i18n-(?!html\b)([a-zA-Z][\w-]*)=(["'])([^"']+)\2/g)];
      let updatedTag = fullTag;
      for (const m of attrMatches) {
        const targetAttr = m[1];
        const key = m[3];
        if (!Object.prototype.hasOwnProperty.call(strings, key)) continue;
        const escapedVal = String(strings[key]).replace(/"/g, '&quot;');
        const attrRegex = new RegExp(`(\\s${targetAttr}=)(["'])[^"']*\\2`, 'i');
        if (attrRegex.test(updatedTag)) {
          updatedTag = updatedTag.replace(attrRegex, `$1"${escapedVal}"`);
        } else {
          updatedTag = updatedTag.replace(/(\s*\/?>$)/, ` ${targetAttr}="${escapedVal}"$1`);
        }
      }
      return updatedTag;
    });
  }

  // 4. Route-aware [data-lang] switcher & internal link localisation
  if (routeOpts?.defaultLocale && routeOpts.pageOutputPath) {
    const basePrefix = routeOpts.base && routeOpts.base !== '/' ? routeOpts.base.replace(/\/$/, '') : '';
    const cleanRoute = outputPathToCleanRoute(routeOpts.pageOutputPath);
    const defaultLoc = routeOpts.defaultLocale;
    const isDefaultLoc = localeId === defaultLoc;
    const allLocaleSet = new Set(routeOpts.allLocaleIds || []);

    // 4a. Rewrite <a ... data-lang="xx" ...> hrefs to preserve current page route and set active state
    html = html.replace(/<a\b([^>]*?\sdata-lang=(["'])([^"']+)\2[^>]*)>/gi, (match, attrs, _q, lang) => {
      const targetHref = sanitizeUrl(
        lang === defaultLoc ? `${basePrefix}${cleanRoute}` : `${basePrefix}/${lang}${cleanRoute}`
      );

      let updated = attrs;
      if (/\bclass=(["'])([^"']*)\1/i.test(updated)) {
        updated = updated.replace(/\bclass=(["'])([^"']*)\1/i, (_cm: string, cq: string, cls: string) => {
          const tokens = cls.split(/\s+/).filter((t) => t && t !== 'active');
          if (lang === localeId) tokens.push('active');
          return `class=${cq}${tokens.join(' ')}${cq}`;
        });
      } else if (lang === localeId) {
        updated += ' class="active"';
      }

      if (/\bhref=(["'])[^"']*\1/i.test(updated)) {
        updated = updated.replace(/\bhref=(["'])[^"']*\1/i, `href="${targetHref}"`);
      } else {
        updated += ` href="${targetHref}"`;
      }

      return `<a${updated}>`;
    });

    // 4b. On non-default locales, adjust cloned relative root-asset depth (`./assets/` -> `../assets/`),
    //     localise any remaining root-relative internal page links, and update canonical/og:url metadata.
    if (!isDefaultLoc) {
      const fileDir = path.dirname(routeOpts.pageOutputPath.replace(/\\/g, '/'));
      let defaultRel = fileDir === '.' || fileDir === '' ? './' : path.posix.relative(fileDir, '.') + '/';
      if (!defaultRel.endsWith('/')) defaultRel += '/';
      const localeAssetRel = defaultRel === './' ? '../' : '../' + defaultRel;
      const escapedRel = defaultRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rootStaticRe = new RegExp(`(\\b(?:href|src)=(["']))${escapedRel}((?:assets\\/|favicon[^"'?]*|manifest\\.json|opensearch\\.xml)[^"']*)\\2`, 'gi');
      html = html.replace(rootStaticRe, (_m, attrPrefix, quote, tail) => `${attrPrefix}${localeAssetRel}${tail}${quote}`);

      if (routeOpts.knownRoutes && routeOpts.knownRoutes.size > 0) {
        html = html.replace(/<a\b([^>]*)>/gi, (match, attrs) => {
          if (/\bdata-lang=/i.test(attrs)) return match;
          const hrefMatch = attrs.match(/\bhref=(["'])(\/[^"']*)\1/i);
          if (!hrefMatch) return match;
          const rawHref = hrefMatch[2];
          if (rawHref.startsWith('//') || rawHref.startsWith('/assets/')) return match;

          const qIdx = rawHref.search(/[?#]/);
          const rawPathname = qIdx === -1 ? rawHref : rawHref.slice(0, qIdx);
          const suffix = qIdx === -1 ? '' : rawHref.slice(qIdx);

          // Skip if already prefixed with a locale id
          const firstSeg = rawPathname.split('/').filter(Boolean)[0];
          if (firstSeg && allLocaleSet.has(firstSeg)) return match;

          const normalizedCheck = rawPathname === '/' ? '/' : (rawPathname.endsWith('/') ? rawPathname : `${rawPathname}/`);
          if (!routeOpts.knownRoutes!.has(normalizedCheck)) return match;

          const localizedHref = sanitizeUrl(`${basePrefix}/${localeId}${rawPathname}`) + suffix;
          const nextAttrs = attrs.replace(/\bhref=(["'])(\/[^"']*)\1/i, `href="${localizedHref}"`);
          return `<a${nextAttrs}>`;
        });
      }

      if (routeOpts.siteUrl) {
        let end = routeOpts.siteUrl.length;
        while (end > 0 && routeOpts.siteUrl.charCodeAt(end - 1) === 47) end--;
        const cleanSiteUrl = routeOpts.siteUrl.slice(0, end);
        const defaultCanonical = `${cleanSiteUrl}${sanitizeUrl(`${basePrefix}${cleanRoute}`)}`;
        const localeCanonical = `${cleanSiteUrl}${sanitizeUrl(`${basePrefix}/${localeId}${cleanRoute}`)}`;
        html = html
          .replace(`rel="canonical" href="${defaultCanonical}"`, `rel="canonical" href="${localeCanonical}"`)
          .replace(`property="og:url" content="${defaultCanonical}"`, `property="og:url" content="${localeCanonical}"`);
      }
    }
  }

  // 5. Update <html lang="..."> and dir attribute on non-default or RTL locales
  html = html.replace(/<html\s+lang="[^"]*"(\s+dir="[^"]*")?/, () => {
    const safeDir = localeDir && localeDir !== 'ltr' ? ` dir="${String(localeDir).replace(/[^\w-]/g, '')}"` : '';
    return `<html lang="${localeId}"${safeDir}`;
  });

  // 6. Update DOCMD_LOCALE to the target locale
  html = html.replace(
    /window\.DOCMD_LOCALE\s*=\s*"[^"]*"/,
    `window.DOCMD_LOCALE = "${localeId}"`
  );

  return html;
}
