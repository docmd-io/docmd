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

import path from 'node:path';
import nativeFs from 'node:fs';
import crypto from 'node:crypto';
import { findMonorepoRoot } from '@docmd/utils';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CACHE_SCHEMA_VERSION = 1;
const MAX_PARSE_CACHE_ENTRIES = 6000;

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.docmd',
  '.threads',
  '.cache',
  '.DS_Store',
]);

/* ── Project-Level Fingerprint Cache ───────────────────────────────────── */

export interface ProjectBuildCacheRecord {
  schema: number;
  fingerprint: string;
  pages: number;
  concerns: number;
  updatedAt: number;
}

function hashDirectoryTree(
  hasher: crypto.Hash,
  rootDir: string,
  excludedAbsDirs: Set<string>,
  prefix: string,
): void {
  if (!rootDir || !nativeFs.existsSync(rootDir)) return;
  const resolvedRoot = path.resolve(rootDir);

  function walk(dir: string) {
    let entries: nativeFs.Dirent[];
    try {
      entries = nativeFs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      if (entry.name.startsWith('.') && entry.name !== '.docmd-ignore') continue;

      const full = path.join(dir, entry.name);
      if (excludedAbsDirs.has(full)) continue;

      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(resolvedRoot, full);
        try {
          const st = nativeFs.statSync(full);
          // For small config/navigation files, hash content directly so same-ms writes always invalidate.
          if (
            st.size <= 65536 &&
            (entry.name.startsWith('docmd.config.') || entry.name === 'navigation.json' || entry.name === 'config.js')
          ) {
            const buf = nativeFs.readFileSync(full);
            hasher.update(`${prefix}:${rel}:c:`).update(buf).update('\n');
          } else {
            hasher.update(`${prefix}:${rel}:${st.size}:${Math.trunc(st.mtimeMs)}:${Math.trunc(st.ctimeMs)}\n`);
          }
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  walk(resolvedRoot);
}

function hashLocalMonorepoAssets(hasher: crypto.Hash, templateName: string): void {
  const isLocal =
    process.env.DOCMD_LOCAL === 'true' ||
    process.env.DOCMD_DEV === 'true';
  if (!isLocal) return;

  const repoRoot = findMonorepoRoot(__dirname);
  if (!repoRoot) return;

  const slug = String(templateName || 'default').replace(/^@docmd\//, '').replace(/^template-/, '');
  const dirsToCheck = [
    path.join(repoRoot, 'packages', 'ui', 'assets'),
    path.join(repoRoot, 'packages', 'ui', 'templates'),
    path.join(repoRoot, 'packages', 'plugins', 'search', 'assets'),
    path.join(repoRoot, 'packages', 'plugins', 'search', 'dist'),
  ];
  if (slug && slug !== 'default') {
    dirsToCheck.push(
      path.join(repoRoot, 'packages', 'templates', slug, 'dist', 'assets'),
      path.join(repoRoot, 'packages', 'templates', slug, 'dist', 'templates'),
    );
  }
  const emptyExcludes = new Set<string>();
  for (const d of dirsToCheck) {
    hashDirectoryTree(hasher, d, emptyExcludes, `mono:${path.relative(repoRoot, d)}`);
  }
}

export interface ProjectFingerprintOptions {
  projectRoot: string;
  outputDir: string;
  coreVersion: string;
  isDev: boolean;
  offline: boolean;
  liveServer: boolean;
  templateName?: string;
  sharedAssetsDir?: string;
  extraConfigKey?: string;
}

export function computeProjectFingerprint(opts: ProjectFingerprintOptions): string {
  const hasher = crypto.createHash('sha256');
  hasher.update(`schema:${CACHE_SCHEMA_VERSION}\n`);
  hasher.update(`core:${opts.coreVersion}\n`);
  hasher.update(`flags:${opts.isDev ? 1 : 0}:${opts.offline ? 1 : 0}:${opts.liveServer ? 1 : 0}\n`);
  if (opts.extraConfigKey) {
    hasher.update(`extra:${opts.extraConfigKey}\n`);
  }

  const excluded = new Set<string>([path.resolve(opts.outputDir)]);
  hashDirectoryTree(hasher, opts.projectRoot, excluded, 'src');

  if (opts.sharedAssetsDir && nativeFs.existsSync(opts.sharedAssetsDir)) {
    hashDirectoryTree(hasher, opts.sharedAssetsDir, excluded, 'shared');
  }

  hashLocalMonorepoAssets(hasher, opts.templateName || 'default');

  return hasher.digest('hex');
}

function getBuildManifestPath(cacheDir: string, outputDir: string): string {
  const outKey = crypto.createHash('sha256').update(path.resolve(outputDir)).digest('hex').slice(0, 12);
  return path.join(cacheDir, `build-manifest-${outKey}.json`);
}

export function readProjectBuildCache(
  cacheDir: string,
  outputDir: string,
): ProjectBuildCacheRecord | null {
  try {
    const manifestPath = getBuildManifestPath(cacheDir, outputDir);
    if (!nativeFs.existsSync(manifestPath)) return null;
    if (!nativeFs.existsSync(path.join(outputDir, 'index.html'))) return null;
    const raw = JSON.parse(nativeFs.readFileSync(manifestPath, 'utf8'));
    if (raw && raw.schema === CACHE_SCHEMA_VERSION && typeof raw.fingerprint === 'string') {
      return raw as ProjectBuildCacheRecord;
    }
  } catch {
    // Ignore corrupt cache files
  }
  return null;
}

export function writeProjectBuildCache(
  cacheDir: string,
  outputDir: string,
  record: Omit<ProjectBuildCacheRecord, 'schema' | 'updatedAt'>,
): void {
  try {
    nativeFs.mkdirSync(cacheDir, { recursive: true });
    const manifestPath = getBuildManifestPath(cacheDir, outputDir);
    const payload: ProjectBuildCacheRecord = {
      schema: CACHE_SCHEMA_VERSION,
      ...record,
      updatedAt: Date.now(),
    };
    nativeFs.writeFileSync(manifestPath, JSON.stringify(payload));
  } catch {
    // Cache writes are best-effort
  }
}

/* ── Per-File Markdown Parse Cache ─────────────────────────────────────── */

export interface CachedParseResult {
  frontmatter: Record<string, any>;
  htmlContent: string;
  headings: any[];
}

export class MarkdownParseCache {
  private readonly filePath: string;
  private readonly entries = new Map<string, CachedParseResult>();
  private dirty = false;

  constructor(cacheDir: string) {
    this.filePath = path.join(cacheDir, 'parse-cache-v1.json');
    this.load();
  }

  private load(): void {
    try {
      if (!nativeFs.existsSync(this.filePath)) return;
      const raw = JSON.parse(nativeFs.readFileSync(this.filePath, 'utf8'));
      if (raw && raw.schema === CACHE_SCHEMA_VERSION && raw.entries && typeof raw.entries === 'object') {
        for (const [k, v] of Object.entries(raw.entries)) {
          if (v && typeof v === 'object') {
            this.entries.set(k, v as CachedParseResult);
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  public get(key: string): CachedParseResult | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    // Refresh recency for LRU eviction
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit;
  }

  public set(key: string, value: CachedParseResult): void {
    if (this.entries.has(key)) this.entries.delete(key);
    this.entries.set(key, value);
    this.dirty = true;
    while (this.entries.size > MAX_PARSE_CACHE_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  public save(): void {
    if (!this.dirty) return;
    try {
      nativeFs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const obj: Record<string, CachedParseResult> = {};
      for (const [k, v] of this.entries) {
        obj[k] = v;
      }
      nativeFs.writeFileSync(
        this.filePath,
        JSON.stringify({ schema: CACHE_SCHEMA_VERSION, entries: obj }),
      );
      this.dirty = false;
    } catch {
      // Best-effort flush
    }
  }
}

export function computeMarkdownParseKey(parts: {
  coreVersion: string;
  rawContent: string;
  codeHighlight: boolean;
  isOfflineMode: boolean;
  relativePathToRoot: string;
  outputPrefix: string;
  defaultLocale: string;
  base: string;
  strict: boolean;
  isIndex: boolean;
  pluginSig: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      [
        CACHE_SCHEMA_VERSION,
        parts.coreVersion,
        parts.codeHighlight ? '1' : '0',
        parts.isOfflineMode ? '1' : '0',
        parts.relativePathToRoot,
        parts.outputPrefix,
        parts.defaultLocale,
        parts.base,
        parts.strict ? '1' : '0',
        parts.isIndex ? '1' : '0',
        parts.pluginSig,
        parts.rawContent,
      ].join('\0'),
    )
    .digest('hex');
}

/* ── Config Change Classifier (Surgical Dev Hot-Reload) ────────────────── */

const VISUAL_ONLY_KEYS = new Set([
  'template',
  'templates',
  'theme',
  'layout',
  'navigation',
  'logo',
  'favicon',
  'title',
  'siteTitle',
  'blog',
  'copyCode',
  'pageNavigation',
  'autoTitleFromH1',
  'notFound',
]);

export type ConfigChangeScope = 'none' | 'visual-only' | 'full';

/**
 * Diff two raw/normalized config objects to determine whether a dev reload
 * only needs to re-render HTML shells + template assets (skipping heavy
 * post-build search/OKF/LLMs/sitemap indexing) or requires a full rebuild.
 */
export function classifyConfigChange(
  prev: Record<string, any> | null | undefined,
  next: Record<string, any> | null | undefined,
): ConfigChangeScope {
  if (!prev || !next) return 'full';
  const keys = new Set([
    ...Object.keys(prev).filter((k) => !k.startsWith('_')),
    ...Object.keys(next).filter((k) => !k.startsWith('_')),
  ]);

  let changed = false;
  for (const key of keys) {
    const a = JSON.stringify(prev[key] ?? null);
    const b = JSON.stringify(next[key] ?? null);
    if (a === b) continue;
    changed = true;
    if (!VISUAL_ONLY_KEYS.has(key)) {
      return 'full';
    }
  }
  return changed ? 'visual-only' : 'none';
}
