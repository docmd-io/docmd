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
import type { ResolvedAsset } from '@docmd/api';
import nodeFs from 'fs';
import { fsUtils as fs } from '@docmd/utils';
import { TUI } from '@docmd/tui';
import { renderPages } from './generator.js';
import { resolveLocaleSrcDir, resolveFallbackSrcDir } from './i18n.js';
import { normalizeNavPaths } from '@docmd/parser';
import { buildAutoNav } from '../utils/auto-router.js';
import { normalizeBannerItem, VALID_BANNER_POSITIONS } from '../utils/config-schema.js';

/**
 * Filter out "ghost" versions - configured versions whose source directories
 * don't actually exist on disk. Mutates `config.versions.all` in place.
 *
 * T-Z6: if the *current* version's directory is missing, that's a hard
 * error (not just a warning) — the current version is what users see
 * by default, so a missing directory silently produces a 0-page build
 * with no actionable message. The build aborts with a clear pointer
 * to the missing directory and the version id.
 */
export async function filterGhostVersions(config: any, CWD: string, isDev: boolean) {
  if (!config.versions?.all) return;

  const validVersions = [];
  for (const v of config.versions.all) {
    const vSrcDir = path.resolve(CWD, v.dir);
    if (await fs.exists(vSrcDir)) {
      validVersions.push(v);
    } else {
      // T-Z6: missing current version directory is a hard error.
      // Old (non-current) versions are still soft-warns.
      const isCurrent = v.id === config.versions.current;
      if (isCurrent) {
        throw new Error(
          `Current version directory missing: ${vSrcDir} (version: ${v.id}). ` +
          `The "current" version is what users see by default; the build cannot ` +
          `continue without it. Either create the directory or point "current" ` +
          `at a version that exists.`
        );
      }
      if (!isDev) TUI.warn(`Skipping missing version: ${v.id} (${v.dir})`);
    }
  }
  config.versions.all = validVersions;
}

/**
 * Smart filter: remove navigation items that point to files which don't exist
 * in a specific version directory. Prevents broken links when pages were
 * added or removed between versions.
 *
 * When fallbackSrcDir is provided (i18n with inherited pages), the filter
 * keeps nav items that exist in EITHER the locale dir or the fallback dir,
 * since fallback pages are generated with a "not translated" warning.
 */
export function filterNavForVersion(items: any[], vSrcDir: string, fallbackSrcDir?: string | null): any[] {
  return items.reduce((acc, item) => {
    const newItem = { ...item };

    if (newItem.children) {
      newItem.children = filterNavForVersion(newItem.children, vSrcDir, fallbackSrcDir);
    }

    if (newItem.path && !newItem.path.startsWith('http') && !newItem.external) {
      let relativeFilePath = newItem.path.replace(/^\//, '');
      // Reverse clean-URL normalisation to find the source file
      const contentExts = ['.md', '.markdown', '.mdx', '.ejs'];
      const hasContentExt = (p: string) => /\.(md|markdown|mdx|ejs)$/i.test(p);
      const candidateExists = (c: string) => {
        if (!c) return false;
        if (nodeFs.existsSync(path.join(vSrcDir, c))) return true;
        if (fallbackSrcDir && nodeFs.existsSync(path.join(fallbackSrcDir, c))) return true;
        return false;
      };

      if (relativeFilePath.endsWith('/') || relativeFilePath === '') {
        // Trailing slash (or root) → could be folder/index.*, folder/README.*, or file.*
        const dir = relativeFilePath.replace(/\/$/, '');
        const prefix = dir ? dir + '/' : '';
        const indexCandidates = [
          ...contentExts.map(ext => `${prefix}index${ext}`),
          `${prefix}README.md`, `${prefix}readme.md`,
          `${prefix}README.markdown`, `${prefix}readme.markdown`,
          `${prefix}README.mdx`, `${prefix}readme.mdx`,
          ...(dir ? contentExts.map(ext => `${dir}${ext}`) : []),
        ];

        const found = indexCandidates.find(candidateExists);
        relativeFilePath = found || `${prefix}index.md`;
      } else if (!hasContentExt(relativeFilePath)) {
        const found = contentExts.map(ext => relativeFilePath + ext).find(candidateExists);
        relativeFilePath = found || (relativeFilePath + '.md');
      }

      const absoluteFilePath = path.join(vSrcDir, relativeFilePath);
      try {
        if (!nodeFs.existsSync(absoluteFilePath)) {
          // If a fallback dir exists, check there too before removing
          if (fallbackSrcDir) {
            const fallbackFilePath = path.join(fallbackSrcDir, relativeFilePath);
            try {
              if (!nodeFs.existsSync(fallbackFilePath)) return acc;
            } catch { return acc; }
          } else {
            return acc;
          }
        }
      } catch { return acc; }
    }

    acc.push(newItem);
    return acc;
  }, []);
}

/**
 * Resolve the active navigation for a version - checks for navigation.json (Nav V2),
 * then per-version config override, then falls back to the global config navigation.
 */
export function resolveVersionNav(v: any, vSrcDir: string, configNavigation: any, fallbackSrcDir?: string | null): any {
  let activeNav = configNavigation;

  try {
    const navJsonPath = path.join(vSrcDir, 'navigation.json');
    if (nodeFs.existsSync(navJsonPath)) {
      const rawNav = nodeFs.readFileSync(navJsonPath, 'utf-8');
      activeNav = JSON.parse(rawNav);
    } else if (v.navigation) {
      activeNav = v.navigation;
    }
  } catch (err) {
    TUI.warn(`Failed to parse navigation.json in ${vSrcDir}: ${err.message}`);
    activeNav = v.navigation || configNavigation;
  }

  if (!activeNav || activeNav.length === 0) {
    const navDir = fallbackSrcDir || vSrcDir;
    activeNav = buildAutoNav(navDir);
  }

  // Clone activeNav before mutating to avoid modifying global config
  activeNav = JSON.parse(JSON.stringify(activeNav));
  normalizeNavPaths(activeNav);

  return activeNav;
}

/**
 * Build all versions for a given base config and output directory.
 * Returns pages array with output paths prefixed for non-current versions.
 */
export async function buildVersions({
  config,
  outputDir,
  hooks,
  buildHash,
  options,
  CWD,
  pathPrefix = '',
  onProgress,
  targetFiles,
  coreVersion,
  resolvedAssets
}: {
  config: any;
  outputDir: string;
  hooks: any;
  buildHash: string;
  options: any;
  CWD: string;
  pathPrefix?: string;
  onProgress?: (current: number, total: number) => void;
  targetFiles?: string[];
  coreVersion?: string;
  resolvedAssets: readonly ResolvedAsset[];
}): Promise<any[]> {
  const allPages = [];

  // Pre-scan: determine which versions have i18n support for the current locale
  const versionI18nMap: Record<string, boolean> = {};
  for (const v of config.versions.all) {
    const baseSrcDir = path.resolve(CWD, v.dir);
    const localeSrcDir = resolveLocaleSrcDir(baseSrcDir, config);
    versionI18nMap[v.id] = await fs.exists(localeSrcDir);
  }
  config._versionI18nMap = versionI18nMap;

  for (const v of config.versions.all) {
    const isCurrent = v.id === config.versions.current;
    const baseSrcDir = path.resolve(CWD, v.dir);

    // When i18n is enabled, resolve to the locale-specific subdirectory
    // e.g., docs/ → docs/en/ for English locale
    // Graceful fallback: if the locale subdir doesn't exist but the base dir does,
    // use the base dir directly (supports old versions without locale dirs)
    let vSrcDir = resolveLocaleSrcDir(baseSrcDir, config);
    let fallbackSrcDir = resolveFallbackSrcDir(baseSrcDir, config);
    let versionHasI18n = true;

    if (!await fs.exists(vSrcDir) && await fs.exists(baseSrcDir)) {
      // Locale subdir doesn't exist but base dir does - this version has no i18n structure
      versionHasI18n = false;
      if (config._activeLocale && config._activeLocale.id !== config._defaultLocale) {
        // Non-default locale: skip entirely (no translations for this version)
        continue;
      }
      // Default locale: use the base dir directly (backward compat for old versions)
      vSrcDir = baseSrcDir;
      fallbackSrcDir = null;
    }

    if (!await fs.exists(vSrcDir)) {
      if (!options.isDev) TUI.warn(`Version directory missing: ${v.dir}. Skipping ${v.id}...`);
      continue;
    }

    // Surgical incremental prune: when rebuilding specific targetFiles, skip any version
    // whose source directory (or fallback directory) does not contain any target file.
    if (targetFiles && targetFiles.length > 0) {
      const resolvedVSrc = path.resolve(vSrcDir);
      const resolvedFallback = fallbackSrcDir ? path.resolve(fallbackSrcDir) : null;
      const matchesVersion = targetFiles.some((t) => {
        const abs = path.resolve(CWD, t);
        return (
          abs.startsWith(resolvedVSrc + path.sep) ||
          abs === resolvedVSrc ||
          (resolvedFallback !== null && (abs.startsWith(resolvedFallback + path.sep) || abs === resolvedFallback))
        );
      });
      if (!matchesVersion) continue;
    }

    // Determine the full output prefix for this version combining locale prefix + version prefix
    // Only non-current versions get a version prefix.
    const versionPrefixSegment = isCurrent ? '' : v.id + '/';
    const combinedOutputPrefix = pathPrefix + versionPrefixSegment;

    const activeNav = resolveVersionNav(v, vSrcDir, config.navigation, fallbackSrcDir);
    const cleanedNav = filterNavForVersion(activeNav, vSrcDir, fallbackSrcDir);

    const versionLayout = config.layout ? { ...config.layout } : {};
    const vBanners = v.banners || v.banner || v.layout?.banners || v.layout?.banner;
    if (vBanners) {
      const mergedBanners = { ...(versionLayout.banners || {}) };
      if (Array.isArray(vBanners)) {
        for (const item of vBanners) {
          const norm = normalizeBannerItem(item, 'top');
          if (norm && VALID_BANNER_POSITIONS.has(norm.position)) {
            mergedBanners[norm.position] = norm;
          }
        }
      } else if (typeof vBanners === 'object') {
        if (vBanners.content || vBanners.html || vBanners.image || vBanners.link) {
          const norm = normalizeBannerItem(vBanners, vBanners.position || 'top');
          if (norm && VALID_BANNER_POSITIONS.has(norm.position)) {
            mergedBanners[norm.position] = norm;
          }
        } else {
          for (const [posKey, item] of Object.entries(vBanners)) {
            if (VALID_BANNER_POSITIONS.has(posKey)) {
              const norm = normalizeBannerItem(item, posKey);
              if (norm) mergedBanners[posKey] = norm;
            }
          }
        }
      } else if (typeof vBanners === 'string') {
        const norm = normalizeBannerItem(vBanners, 'top');
        if (norm) mergedBanners[norm.position] = norm;
      }
      versionLayout.banners = mergedBanners;
      versionLayout.banner = mergedBanners['top'] || null;
    }

    const versionedConfig = {
      ...config,
      layout: versionLayout,
      _activeVersion: v,
      _versionHasI18n: versionHasI18n,
      navigation: cleanedNav
    };

    const pages = await renderPages({
      config: versionedConfig,
      srcDir: vSrcDir,
      fallbackSrcDir,
      outputDir, // We always pass root outputDir so relativePathToRoot computes perfectly
      hooks,
      buildHash,
      options,
      outputPrefix: combinedOutputPrefix,
      onProgress,
      targetFiles,
      coreVersion,
      resolvedAssets
    });

    allPages.push(...pages);
  }

  return allPages;
}
