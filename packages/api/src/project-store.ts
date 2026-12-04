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

import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { safePath, asUserPath } from '@docmd/utils';

export interface EnvironmentInfo {
  readonly isCI: boolean;
  readonly isContainer: boolean;
  readonly isTest: boolean;
  readonly isInteractive: boolean;
  readonly isWritable: boolean;
}

export interface ConfigOwnershipState {
  origin: 'docmd-auto' | 'user';
  file: string;
  sha256: string;
  generatedAt?: string;
  updatedAt: string;
  docmdVersion?: string;
}

export interface ProjectState {
  version: number;
  docmdVersion?: string;
  lastBuildAt?: string;
  lastIndexAt?: string;
  engine?: string;
  config?: ConfigOwnershipState;
  meta?: Record<string, any>;
}

export interface FileLedgerEntry {
  mtimeMs: number;
  size: number;
  sha256: string;
  lastIndexedAt?: string;
}

export interface ProgressiveDiffResult {
  added: string[];
  modified: string[];
  unchanged: string[];
  removed: string[];
}

export function detectEnvironment(projectRoot: string): EnvironmentInfo {
  const isCI = Boolean(
    process.env.CI === 'true' ||
    process.env.CI === '1' ||
    process.env.GITHUB_ACTIONS === 'true' ||
    process.env.VERCEL === '1' ||
    process.env.NETLIFY === 'true' ||
    process.env.CF_PAGES === '1'
  );
  const isContainer = process.env.DOCMD_CONTAINER === 'true';
  const isTest = Boolean(
    process.env.DOCMD_TEST === 'true' ||
    process.env.NODE_ENV === 'test' ||
    process.env.npm_lifecycle_event === 'test'
  );
  const isInteractive = Boolean(process.stdout.isTTY && process.stdin.isTTY && !isCI && !isTest);

  let isWritable = false;
  try {
    fs.accessSync(projectRoot, fs.constants.W_OK);
    isWritable = true;
  } catch {
    isWritable = false;
  }

  return Object.freeze({ isCI, isContainer, isTest, isInteractive, isWritable });
}

export function sha256String(content: string | Buffer): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Environment-aware `.docmd/` project state and progressive cache store.
 *
 * - Reads existing `.docmd/` state/caches whenever present (including CI with restored cache).
 * - Writes state/caches when the project root is writable (silently degrades to in-memory
 *   when running on read-only filesystems or restricted containers).
 * - Isolates per-plugin caches inside `.docmd/cache/plugins/<safePluginName>/`.
 */
export class ProjectStore {
  public readonly projectRoot: string;
  public readonly dotDir: string;
  public readonly env: EnvironmentInfo;

  private _state: ProjectState | null = null;
  private _ledger: Record<string, FileLedgerEntry> | null = null;
  private _canWriteDotDir: boolean | null = null;

  constructor(projectRoot: string) {
    this.projectRoot = path.resolve(projectRoot);
    this.dotDir = path.join(this.projectRoot, '.docmd');
    this.env = detectEnvironment(this.projectRoot);
  }

  /** True if `.docmd/` already exists or can be created safely in this environment. */
  public canPersist(): boolean {
    if (this._canWriteDotDir !== null) return this._canWriteDotDir;
    if (!this.env.isWritable) {
      this._canWriteDotDir = false;
      return false;
    }
    try {
      if (fs.existsSync(this.dotDir)) {
        fs.accessSync(this.dotDir, fs.constants.W_OK);
        this._canWriteDotDir = true;
        return true;
      }
      fs.mkdirSync(this.dotDir, { recursive: true });
      this._canWriteDotDir = true;
      return true;
    } catch {
      this._canWriteDotDir = false;
      return false;
    }
  }

  /** True if `.docmd/` already exists on disk (even on read-only CI mounts). */
  public exists(): boolean {
    try {
      return fs.existsSync(this.dotDir);
    } catch {
      return false;
    }
  }

  /** Read `.docmd/state.json` (or return default in-memory state). */
  public readState(): ProjectState {
    if (this._state) return this._state;
    const statePath = path.join(this.dotDir, 'state.json');
    try {
      if (fs.existsSync(statePath)) {
        const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this._state = parsed as ProjectState;
          return this._state;
        }
      }
    } catch {
      // Corrupt or unreadable state — start fresh
    }
    this._state = { version: 1 };
    return this._state;
  }

  /** Merge updates into `.docmd/state.json` (no-op on disk if read-only). */
  public writeState(patch: Partial<ProjectState>): ProjectState {
    const current = this.readState();
    const next: ProjectState = {
      ...current,
      ...patch,
      version: 1,
    };
    this._state = next;
    if (!this.canPersist()) return next;
    try {
      const statePath = path.join(this.dotDir, 'state.json');
      fs.mkdirSync(this.dotDir, { recursive: true });
      fs.writeFileSync(statePath, JSON.stringify(next, null, 2) + '\n', 'utf8');
    } catch {
      // Non-fatal: keep in-memory state
    }
    return next;
  }

  /**
   * Ensure `.docmd/` is listed in the local project's `.gitignore` (only when
   * `.gitignore` already exists in a local non-CI, non-test writable project).
   */
  public ensureGitignored(): void {
    if (this.env.isCI || this.env.isTest || !this.env.isWritable) return;
    const gitignorePath = path.join(this.projectRoot, '.gitignore');
    try {
      if (!fs.existsSync(gitignorePath)) return;
      const content = fs.readFileSync(gitignorePath, 'utf8');
      if (/^\s*\.docmd\/?\s*$/m.test(content)) return;
      const prefix = content.endsWith('\n') || content.length === 0 ? '' : '\n';
      fs.appendFileSync(gitignorePath, `${prefix}.docmd/\n`, 'utf8');
    } catch {
      // Non-fatal
    }
  }

  /**
   * Return an isolated cache directory path for a built-in subsystem or plugin.
   * Returns null if disk persistence is unavailable and the directory doesn't exist.
   */
  public getCacheDir(namespace: string, subKey?: string): string | null {
    const cleanNs = String(namespace).replace(/[^a-zA-Z0-9._-]/g, '_');
    const segments = subKey
      ? ['cache', cleanNs, String(subKey).replace(/[^a-zA-Z0-9._-]/g, '_')]
      : ['cache', cleanNs];
    const target = safePath(this.dotDir, asUserPath(segments.join('/')));
    if (fs.existsSync(target)) return target;
    if (!this.canPersist()) return null;
    try {
      fs.mkdirSync(target, { recursive: true });
      return target;
    } catch {
      return null;
    }
  }

  /** Convenience isolated cache directory for a plugin (`ctx.cacheDir`). */
  public getPluginCacheDir(pluginName: string): string | null {
    const clean = pluginName.replace(/^@docmd\/(plugin|template)-/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
    return this.getCacheDir('plugins', clean || 'default');
  }

  /** Read the progressive file manifest `.docmd/manifest/files.json`. */
  public readFileLedger(): Record<string, FileLedgerEntry> {
    if (this._ledger) return this._ledger;
    const ledgerPath = path.join(this.dotDir, 'manifest', 'files.json');
    try {
      if (fs.existsSync(ledgerPath)) {
        const parsed = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this._ledger = parsed as Record<string, FileLedgerEntry>;
          return this._ledger;
        }
      }
    } catch {
      // Ignore corrupt manifest
    }
    this._ledger = {};
    return this._ledger;
  }

  /**
   * Compare a set of project-relative file paths against `.docmd/manifest/files.json`
   * to identify added, modified, unchanged, and removed files for progressive indexing.
   * Uses `mtimeMs + size` fast-path before hashing content with SHA-256.
   */
  public diffFiles(absPaths: string[]): { diff: ProgressiveDiffResult; nextLedger: Record<string, FileLedgerEntry> } {
    const prev = this.readFileLedger();
    const nextLedger: Record<string, FileLedgerEntry> = {};
    const added: string[] = [];
    const modified: string[] = [];
    const unchanged: string[] = [];
    const seen = new Set<string>();
    const nowIso = new Date().toISOString();

    for (const abs of absPaths) {
      const rel = path.relative(this.projectRoot, abs).replace(/\\/g, '/');
      if (!rel || rel.startsWith('..')) continue;
      seen.add(rel);
      try {
        const stat = fs.statSync(abs);
        const existing = prev[rel];
        if (existing && existing.mtimeMs === stat.mtimeMs && existing.size === stat.size) {
          unchanged.push(rel);
          nextLedger[rel] = existing;
          continue;
        }
        const hash = sha256String(fs.readFileSync(abs));
        if (!existing) {
          added.push(rel);
        } else if (existing.sha256 === hash) {
          unchanged.push(rel);
        } else {
          modified.push(rel);
        }
        nextLedger[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, sha256: hash, lastIndexedAt: nowIso };
      } catch {
        // File vanished mid-scan
      }
    }

    const removed = Object.keys(prev).filter((k) => !seen.has(k));
    return { diff: { added, modified, unchanged, removed }, nextLedger };
  }

  /** Persist an updated progressive file ledger. */
  public commitFileLedger(ledger: Record<string, FileLedgerEntry>): void {
    this._ledger = ledger;
    if (!this.canPersist()) return;
    try {
      const manifestDir = path.join(this.dotDir, 'manifest');
      fs.mkdirSync(manifestDir, { recursive: true });
      fs.writeFileSync(path.join(manifestDir, 'files.json'), JSON.stringify(ledger, null, 2) + '\n', 'utf8');
    } catch {
      // Non-fatal
    }
  }
}

const _stores = new Map<string, ProjectStore>();

/** Return (or create) the ProjectStore singleton for `projectRoot`. */
export function getProjectStore(projectRoot: string = process.cwd()): ProjectStore {
  const abs = path.resolve(projectRoot);
  let store = _stores.get(abs);
  if (!store) {
    store = new ProjectStore(abs);
    _stores.set(abs, store);
  }
  return store;
}
