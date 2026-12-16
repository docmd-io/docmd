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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TUI } from '@docmd/api';
import { findMonorepoRoot, resolveMonorepoPackageEntry } from '@docmd/utils';
import { installRuntimeDep, tryLoadAfterInstall } from '@docmd/runtime';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function loadLivePackage(): Promise<any> {
  // 1. Standard node_modules resolution (dynamic specifier keeps @docmd/live optional)
  const liveSpecifier = '@docmd/live';
  try {
    return await import(liveSpecifier);
  } catch { /* fall through */ }

  // 2. Monorepo dev fallback
  const monorepoRoot = findMonorepoRoot(__dirname);
  if (monorepoRoot) {
    const entry = resolveMonorepoPackageEntry(monorepoRoot, '@docmd/live');
    if (entry) {
      return await import(pathToFileURL(entry).href);
    }
  }

  // 3. On-demand install via @docmd/runtime (keeps @docmd/core ~18 MB leaner)
  TUI.info('Installing @docmd/live on demand (first run only)...');
  const installed = await installRuntimeDep('@docmd/live');
  if (installed) {
    const loaded = await tryLoadAfterInstall('@docmd/live');
    if (loaded) return loaded;
  }

  throw new Error(
    'Could not load @docmd/live. Install it manually with `npm install -D @docmd/live` and re-run `docmd live`.'
  );
}

export async function buildLive(options: any = {}) {
  const livePkg = await loadLivePackage();

  if (options.serve === false) {
    TUI.section('Building Live Editor');
    TUI.step('Compiling standalone runtime', 'WAIT');
    await livePkg.build(process.cwd());
    TUI.footer();
  } else {
    await livePkg.start();
  }
}
