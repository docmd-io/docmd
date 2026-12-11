import fs from 'node:fs';
import path from 'node:path';

const _monorepoRootCache = new Map<string, string | null>();

/**
 * Walk upward from `fromDir` to find the docmd monorepo root (a directory
 * containing both `pnpm-workspace.yaml` and a `packages/` folder).
 * Returns `null` outside a monorepo checkout (e.g., global or npm installs).
 */
export function findMonorepoRoot(fromDir: string): string | null {
  const start = path.resolve(fromDir);
  if (_monorepoRootCache.has(start)) {
    return _monorepoRootCache.get(start) ?? null;
  }

  let cursor = start;
  for (let depth = 0; depth < 12; depth++) {
    const wsYaml = path.join(cursor, 'pnpm-workspace.yaml');
    const pkgsDir = path.join(cursor, 'packages');
    if (fs.existsSync(wsYaml) && fs.existsSync(pkgsDir)) {
      _monorepoRootCache.set(start, cursor);
      return cursor;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  _monorepoRootCache.set(start, null);
  return null;
}

export type MonorepoPackageKind = 'plugins' | 'templates' | 'engines' | 'packages';

/**
 * Resolve a monorepo package directory by kind and slug (e.g. `'templates'`, `'summer'`
 * -> `<repo>/packages/templates/summer`), returning `null` if not in a monorepo
 * or if the directory does not exist.
 */
export function resolveMonorepoPackageDir(
  kind: MonorepoPackageKind,
  slug: string,
  fromDir: string
): string | null {
  if (!slug || /[\\/]|\.\./.test(slug)) return null;
  const root = findMonorepoRoot(fromDir);
  if (!root) return null;
  const candidate = kind === 'packages'
    ? path.join(root, 'packages', slug)
    : path.join(root, 'packages', kind, slug);
  return fs.existsSync(path.join(candidate, 'package.json')) ? candidate : null;
}

/**
 * Map a scoped `@docmd/*` package name to its monorepo package directory, if
 * running inside a docmd monorepo checkout.
 */
export function resolveMonorepoPackageByName(pkgName: string, fromDir: string): string | null {
  if (!pkgName || !pkgName.startsWith('@docmd/')) return null;
  const short = pkgName.slice('@docmd/'.length);
  if (short.startsWith('plugin-')) {
    return resolveMonorepoPackageDir('plugins', short.slice('plugin-'.length), fromDir);
  }
  if (short.startsWith('template-')) {
    return resolveMonorepoPackageDir('templates', short.slice('template-'.length), fromDir);
  }
  if (short.startsWith('engine-')) {
    return resolveMonorepoPackageDir('engines', short.slice('engine-'.length), fromDir);
  }
  return resolveMonorepoPackageDir('packages', short, fromDir);
}

/**
 * Resolve the built entry file (`.js`) of a `@docmd/*` package inside the
 * monorepo, checking `package.json` `main` / `exports` and falling back to `dist/index.js`.
 */
export function resolveMonorepoPackageEntry(pkgName: string, fromDir: string): string | null {
  const pkgDir = resolveMonorepoPackageByName(pkgName, fromDir);
  if (!pkgDir) return null;
  try {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
    let relEntry = pkgJson.main;
    if (!relEntry && pkgJson.exports) {
      const rootExp = typeof pkgJson.exports === 'string' ? pkgJson.exports : pkgJson.exports['.'];
      if (typeof rootExp === 'string') relEntry = rootExp;
      else if (rootExp && typeof rootExp === 'object') relEntry = rootExp.import || rootExp.default;
    }
    const candidate = path.resolve(pkgDir, relEntry || 'dist/index.js');
    if (fs.existsSync(candidate)) return candidate;
  } catch {
    // Fallback below
  }
  const fallback = path.join(pkgDir, 'dist', 'index.js');
  return fs.existsSync(fallback) ? fallback : null;
}
