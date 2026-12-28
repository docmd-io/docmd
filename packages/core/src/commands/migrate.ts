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

import { fsUtils as fs, safePath } from '@docmd/utils';
import path from 'path';
import nativeFs from 'fs';
import { TUI } from '@docmd/api';
import {
  type MigrateSourceId,
  MIGRATE_SOURCES,
  detectSourcePlatform,
  humanizeSlug,
  parseMarkdownSummaryNav,
  parseMetaJsonNav,
  parseMintlifyNav,
  processMigratedDocs,
  stripTrailingSlashes,
  toNavPath,
} from './migrate-helpers.js';

function serializeConfig(obj: any) {
  const json = JSON.stringify(obj, null, 2);
  const cleanJs = json.replace(/"([a-zA-Z_$][a-zA-Z0-9_$]*)":/g, '$1:');
  return `export default ${cleanJs};\n`;
}

export interface MigrateOptions {
  docusaurus?: boolean;
  mkdocs?: boolean;
  vitepress?: boolean;
  starlight?: boolean;
  mintlify?: boolean;
  gitbook?: boolean;
  nextra?: boolean;
  fumadocs?: boolean;
  vocs?: boolean;
  rspress?: boolean;
  docsify?: boolean;
  mdbook?: boolean;
  hugo?: boolean;
  readme?: boolean;
  fern?: boolean;
  redocly?: boolean;
  vuepress?: boolean;
  docus?: boolean;
  jekyll?: boolean;
  'github-wiki'?: boolean;
  githubWiki?: boolean;
  from?: string;
  auto?: boolean;
  upgrade?: boolean;
  dryRun?: boolean;
}

/**
 * Copy Markdown/MDX documentation files recursively while excluding framework boilerplate files/dirs.
 */
async function copyDocsFiltered(
  srcDir: string,
  destDir: string,
  opts: {
    skipDirs?: Set<string>;
    skipFiles?: Set<string>;
    onlyMarkdown?: boolean;
    renameUnderscoreIndex?: boolean;
  } = {}
): Promise<number> {
  if (!nativeFs.existsSync(srcDir)) return 0;
  await fs.ensureDir(destDir);
  const skipDirs = opts.skipDirs || new Set(['node_modules', '.git', '.next', '.vitepress', '.docusaurus', '.vocs', 'dist', 'build', 'public', 'static']);
  const skipFiles = opts.skipFiles || new Set<string>();
  let copied = 0;

  const walk = async (curSrc: string, curDest: string): Promise<void> => {
    const entries = await nativeFs.promises.readdir(curSrc, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.gitbook') continue;
      const fromPath = path.join(curSrc, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        await walk(fromPath, path.join(curDest, entry.name));
      } else if (entry.isFile()) {
        if (skipFiles.has(entry.name) || skipFiles.has(entry.name.toLowerCase())) continue;
        const isDoc = /\.(md|mdx|markdown)$/i.test(entry.name);
        if (opts.onlyMarkdown && !isDoc) continue;
        let targetName = entry.name;
        if (opts.renameUnderscoreIndex && /^_index\.(md|mdx|markdown)$/i.test(entry.name)) {
          targetName = entry.name.slice(1); // _index.md -> index.md
        }
        await fs.ensureDir(curDest);
        await fs.copy(fromPath, path.join(curDest, targetName));
        if (isDoc) copied++;
      }
    }
  };

  await walk(srcDir, destDir);
  return copied;
}

/**
 * Read package.json `name` from a backup dir as a sensible title fallback.
 */
function readPackageNameFallback(dir: string, fallback = 'Docmd Site'): string {
  try {
    const pkgPath = path.join(dir, 'package.json');
    if (nativeFs.existsSync(pkgPath)) {
      const pkg = JSON.parse(nativeFs.readFileSync(pkgPath, 'utf8'));
      if (typeof pkg.name === 'string' && pkg.name.trim()) {
        return humanizeSlug(pkg.name.replace(/^@[^/]+\//, ''));
      }
    }
  } catch { /* ignore */ }
  return fallback;
}

export async function migrateProject(options: MigrateOptions) {
  const CWD = process.cwd();
  const dryRun = options.dryRun === true;

  // Resolve `--from <source>` or `--auto` into the unified source flag
  let selectedSource: MigrateSourceId | null = null;
  if (options.from) {
    const norm = options.from.toLowerCase().trim() as MigrateSourceId;
    if (MIGRATE_SOURCES.some((s) => s.id === norm)) {
      selectedSource = norm;
    } else {
      TUI.error('Unknown migration source', `"${options.from}" is not a supported source. Run "docmd migrate --help" to see all sources.`);
      process.exit(1);
    }
  } else if (options.auto) {
    selectedSource = detectSourcePlatform(CWD);
    if (!selectedSource) {
      TUI.error('Auto-detect failed', 'Could not detect a supported documentation platform in the current directory. Pass an explicit flag (e.g. --docusaurus, --mintlify, --mkdocs).');
      process.exit(1);
    }
    const meta = MIGRATE_SOURCES.find((s) => s.id === selectedSource);
    TUI.info(`Detected documentation platform: ${TUI.cyan(meta?.label || selectedSource)}`);
  } else {
    for (const s of MIGRATE_SOURCES) {
      if ((options as any)[s.id] || (s.id === 'github-wiki' && options.githubWiki)) {
        selectedSource = s.id;
        break;
      }
    }
  }

  const moveFilesToBackup = async (backupDir: string) => {
    const backupName = path.basename(backupDir);
    const files = await nativeFs.promises.readdir(CWD);
    for (const file of files) {
      // N-10: keep lockfiles and package manifests in place — moving them
      // into the backup dir means `npm install` and `pnpm install`
      // would re-resolve from scratch on a recovery.
      if (file === 'node_modules' || file === '.git' || file === backupName || file === 'docmd.config.js') continue;
      if (file === 'package.json' || file === 'package-lock.json' || file === 'yarn.lock' || file === 'pnpm-lock.yaml' || file === 'bun.lockb' || file === 'bun.lock') continue;
      const oldPath = path.resolve(CWD, file);
      const newPath = path.resolve(backupDir, file);
      await nativeFs.promises.rename(oldPath, newPath);
    }
  };

  const planBackupMoves = async (backupName: string): Promise<string[]> => {
    const files = await nativeFs.promises.readdir(CWD);
    return files.filter((f) =>
      f !== 'node_modules' &&
      f !== '.git' &&
      f !== backupName &&
      f !== 'docmd.config.js' &&
      f !== 'package.json' &&
      f !== 'package-lock.json' &&
      f !== 'yarn.lock' &&
      f !== 'pnpm-lock.yaml' &&
      f !== 'bun.lockb' &&
      f !== 'bun.lock'
    );
  };

  const printAndExitDryRun = async (sourceName: string, backupName: string, docmdConfig: object): Promise<void> => {
    const moves = await planBackupMoves(backupName);
    TUI.section(`Dry run: ${sourceName} migration`);
    TUI.item('Would move', `${moves.length} file${moves.length === 1 ? '' : 's'} → ${backupName}/`);
    if (moves.length > 0 && moves.length <= 12) {
      for (const f of moves) TUI.item(' ', f);
    } else if (moves.length > 12) {
      for (const f of moves.slice(0, 10)) TUI.item(' ', f);
      TUI.item(' ', `… and ${moves.length - 10} more`);
    }
    TUI.item('Would write', 'docmd.config.js');
    TUI.item('Config', JSON.stringify(docmdConfig));
    TUI.footer();
    TUI.info('No changes made. Re-run without --dry-run to apply.');
  };

  /**
   * N-9: best-effort MkDocs `nav:` parser.
   */
  const parseMkDocsNav = (rawYaml: string): any[] | null => {
    const lines = rawYaml.split('\n');
    const navIdx = lines.findIndex((l) => /^nav\s*:\s*$/.test(l));
    if (navIdx === -1) return null;

    const root: any[] = [];
    const stack: { indent: number; items: any[] }[] = [{ indent: -1, items: root }];
    const unquote = (s: string) => s.replace(/^(['"])(.*)\1$/, '$2');
    for (let i = navIdx + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^[^\s#-]/.test(line)) break;
      const m = line.match(/^(\s*)-\s+(.+?)(?::\s*(.+?))?\s*$/);
      if (!m) continue;
      const indent = m[1].length;
      let title = unquote(m[2].trim().replace(/:\s*$/, ''));
      let file = unquote((m[3] || '').trim());
      if (!file && !m[2].trim().endsWith(':') && /\.(md|markdown)$/i.test(title)) {
        file = title;
        title = path.basename(title).replace(/\.(md|markdown)$/i, '');
      }
      let item: any = { title };
      if (/^(?:https?:|mailto:|tel:)/i.test(file)) {
        item = { title, path: file, external: true };
      } else if (file && !/^[a-z][a-z0-9+.-]*:/i.test(file)) {
        item = { title, path: '/' + file.replace(/(^|\/)index\.(md|markdown)$/i, '$1').replace(/\.(md|markdown)$/i, '/') };
      }
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const top = stack[stack.length - 1];
      top.items.push(item);
      if (i + 1 < lines.length) {
        const next = lines[i + 1];
        const nm = next.match(/^(\s+)-/);
        if (nm && nm[1].length > indent) {
          item.children = [];
          stack.push({ indent, items: item.children });
        }
      }
    }
    return root.length > 0 ? root : null;
  };

  /**
   * Frontmatter translator for Docusaurus (`id:` dropped, `sidebar_label:` → `nav_title:`).
   */
  const docusaurusFrontmatterHook = (raw: string): { content: string; changed: boolean } => {
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) return { content: raw, changed: false };
    const lines = m[1].split('\n');
    let changed = false;
    const newLines = lines.map((line) => {
      const stripped = line.replace(/\r$/, '');
      if (/^\s*id\s*:\s*.*$/.test(stripped)) { changed = true; return null; }
      const slMatch = stripped.match(/^(\s*)sidebar_label\s*:\s*(.*?)\s*$/);
      if (slMatch) {
        changed = true;
        const indent = slMatch[1];
        let val = slMatch[2];
        const qm = val.match(/^['"](.*)['"]$/);
        if (qm) val = qm[1];
        return `${indent}nav_title: ${val}`;
      }
      return stripped;
    }).filter((l) => l !== null) as string[];
    if (!changed) return { content: raw, changed: false };
    return {
      content: raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, `---\n${newLines.join('\n')}\n---`),
      changed: true,
    };
  };

  /**
   * Frontmatter translator for ReadMe.io (`excerpt:` → `description:`, `categoryUri:` and `metadata:` dropped).
   */
  const readmeFrontmatterHook = (raw: string): { content: string; changed: boolean } => {
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) return { content: raw, changed: false };
    const lines = m[1].split('\n');
    let changed = false;
    // Indentation of the key being dropped; its nested lines have to go with it.
    let droppedIndent = -1;
    const newLines = lines.map((line) => {
      const stripped = line.replace(/\r$/, '');
      if (droppedIndent !== -1) {
        if (stripped.trim() === '' || stripped.search(/\S/) > droppedIndent) return null;
        droppedIndent = -1;
      }
      const exMatch = stripped.match(/^(\s*)excerpt\s*:\s*(.*)$/);
      if (exMatch) {
        changed = true;
        return `${exMatch[1]}description: ${exMatch[2]}`;
      }
      if (/^\s*(?:categoryUri|metadata)\s*:/.test(stripped)) {
        changed = true;
        droppedIndent = stripped.search(/\S/);
        return null;
      }
      return stripped;
    }).filter((l) => l !== null) as string[];
    if (!changed) return { content: raw, changed: false };
    return {
      content: raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, `---\n${newLines.join('\n')}\n---`),
      changed: true,
    };
  };

  // =========================================================================
  // 1. DOCUSAURUS
  // =========================================================================
  if (selectedSource === 'docusaurus') {
    TUI.section('Docusaurus Migration');
    let activeConfigPath = '';
    for (const candidate of ['docusaurus.config.js', 'docusaurus.config.ts', 'docusaurus.config.mjs', 'docusaurus.config.cjs']) {
      const p = path.resolve(CWD, candidate);
      if (nativeFs.existsSync(p)) { activeConfigPath = p; break; }
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'docusaurus.config.js or docusaurus.config.ts not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'docusaurus-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/title:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    let out = 'dist';
    const staticDirMatch = rawConfig.match(/staticDir\s*:\s*['"]([^'"]+)['"]/);
    if (staticDirMatch) out = stripTrailingSlashes(staticDirMatch[1].replace(/^\.\//, '')) || 'static';

    const docmdConfig: any = { title, src: 'docs', out, theme: { appearance: 'system' } };
    const urlMatch = rawConfig.match(/\burl:\s*['"](https?:\/\/[^'"]+)['"]/);
    if (urlMatch) {
      try {
        const parsedUrl = new URL(urlMatch[1]);
        if (parsedUrl.hostname !== 'your-docusaurus-site.example.com') {
          docmdConfig.url = urlMatch[1];
        }
      } catch { /* ignore malformed url */ }
    }

    if (dryRun) {
      await printAndExitDryRun('Docusaurus', 'docusaurus-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const backupDocsDir = path.resolve(backupDir, 'docs');
    const newDocsDir = path.resolve(CWD, 'docs');
    if (nativeFs.existsSync(backupDocsDir)) {
      await fs.copy(backupDocsDir, newDocsDir);
      TUI.step('Migrated documentation content', 'DONE');
    } else {
      await fs.ensureDir(newDocsDir);
      TUI.step('Created new docs directory', 'DONE');
    }

    const backupStaticDir = path.resolve(backupDir, 'static');
    if (nativeFs.existsSync(backupStaticDir) && out !== 'static') {
      await fs.copy(backupStaticDir, path.resolve(CWD, 'static'));
      TUI.step('Migrated static files', 'DONE');
    }

    let stats = { filesProcessed: 0, syntaxConverted: 0, usesMdx: false };
    try {
      stats = await processMigratedDocs(newDocsDir, 'docusaurus', docusaurusFrontmatterHook);
    } catch (err: any) {
      TUI.warn(`Content translation skipped: ${err.message}`);
    }
    if (stats.filesProcessed > 0) {
      TUI.step(`Translated Docusaurus frontmatter/admonitions (${stats.filesProcessed} file(s))`, 'DONE');
    }
    if (stats.usesMdx) {
      docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Docusaurus migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('docusaurus-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 2. MKDOCS / MATERIAL FOR MKDOCS
  // =========================================================================
  } else if (selectedSource === 'mkdocs') {
    TUI.section('MkDocs Migration');
    const configPath = nativeFs.existsSync(path.resolve(CWD, 'mkdocs.yml'))
      ? path.resolve(CWD, 'mkdocs.yml')
      : path.resolve(CWD, 'mkdocs.yaml');

    if (!nativeFs.existsSync(configPath)) {
      TUI.error('Missing configuration', 'mkdocs.yml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'mkdocs-backup');
    const rawConfig = await nativeFs.promises.readFile(configPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/^site_name:\s*['"]?([^'"\n]+)['"]?/m);
    if (titleMatch) title = titleMatch[1].trim();

    let out = 'site';
    const siteDirMatch = rawConfig.match(/^site_dir\s*:\s*['"]?([^'"\n]+)['"]?/m);
    if (siteDirMatch) out = siteDirMatch[1].trim();

    let srcFolder = 'docs';
    const docsDirMatch = rawConfig.match(/^docs_dir\s*:\s*['"]?([^'"\n]+)['"]?/m);
    if (docsDirMatch) srcFolder = docsDirMatch[1].trim();

    const nav = parseMkDocsNav(rawConfig);
    const docmdConfig: any = { title, src: 'docs', out, theme: { appearance: 'system' } };
    const siteUrlMatch = rawConfig.match(/^site_url\s*:\s*['"]?(https?:\/\/[^'"\n]+)['"]?/m);
    if (siteUrlMatch) docmdConfig.url = siteUrlMatch[1].trim();
    if (nav && nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('MkDocs', 'mkdocs-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const backupDocsDir = safePath(backupDir, srcFolder);
    const newDocsDir = path.resolve(CWD, 'docs');
    if (nativeFs.existsSync(backupDocsDir)) {
      await fs.copy(backupDocsDir, newDocsDir);
      TUI.step('Migrated documentation content', 'DONE');
    } else {
      await fs.ensureDir(newDocsDir);
      TUI.step('Created new docs directory', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'mkdocs');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted MkDocs admonitions and tabs in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('MkDocs migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('mkdocs-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 3. VITEPRESS
  // =========================================================================
  } else if (selectedSource === 'vitepress') {
    TUI.section('VitePress Migration');
    let configDir = '';
    let activeConfigPath = '';

    for (const dir of ['.vitepress', 'docs/.vitepress']) {
      for (const ext of ['js', 'ts', 'mjs', 'mts']) {
        const p = path.resolve(CWD, `${dir}/config.${ext}`);
        if (nativeFs.existsSync(p)) {
          configDir = dir;
          activeConfigPath = p;
          break;
        }
      }
      if (activeConfigPath) break;
    }

    if (!activeConfigPath) {
      TUI.error('Missing configuration', '.vitepress/config.[js|ts|mjs|mts] not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'vitepress-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/title:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    const docmdConfig: any = { title, src: 'docs', out: 'dist', theme: { appearance: 'system' } };
    if (dryRun) {
      await printAndExitDryRun('VitePress', 'vitepress-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const isDocsInRoot = configDir === '.vitepress';
    const newDocsDir = path.resolve(CWD, 'docs');
    await fs.ensureDir(newDocsDir);

    if (isDocsInRoot) {
      const files = await nativeFs.promises.readdir(backupDir);
      for (const file of files) {
        if (!file.startsWith('.')) {
          if (file === 'public') {
            await fs.copy(path.resolve(backupDir, file), path.resolve(CWD, 'static'));
          } else {
            await fs.copy(path.resolve(backupDir, file), path.resolve(newDocsDir, file));
          }
        }
      }
      TUI.step('Migrated root content to docs/', 'DONE');
    } else {
      const backupDocsDir = path.resolve(backupDir, 'docs');
      if (nativeFs.existsSync(backupDocsDir)) {
        await fs.copy(backupDocsDir, newDocsDir);
        await fs.remove(path.resolve(newDocsDir, '.vitepress'));
        const nestedPublic = path.resolve(newDocsDir, 'public');
        if (nativeFs.existsSync(nestedPublic)) {
          await fs.copy(nestedPublic, path.resolve(CWD, 'static'));
          await fs.remove(nestedPublic);
        }
        TUI.step('Migrated docs content', 'DONE');
      }
    }

    const stats = await processMigratedDocs(newDocsDir, 'vitepress');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted VitePress containers in ${stats.syntaxConverted} file(s)`, 'DONE');
    }
    if (stats.usesMdx) {
      docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('VitePress migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('vitepress-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 4. ASTRO STARLIGHT
  // =========================================================================
  } else if (selectedSource === 'starlight') {
    TUI.section('Starlight Migration');
    let activeConfigPath = '';
    for (const candidate of ['astro.config.mjs', 'astro.config.ts', 'astro.config.js', 'astro.config.cjs']) {
      const p = path.resolve(CWD, candidate);
      if (nativeFs.existsSync(p)) { activeConfigPath = p; break; }
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'astro.config.mjs or astro.config.ts not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'starlight-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/title:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    const docmdConfig: any = { title, src: 'docs', out: 'dist', theme: { appearance: 'system' } };
    if (dryRun) {
      await printAndExitDryRun('Starlight', 'starlight-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const backupDocsDir = path.resolve(backupDir, 'src/content/docs');
    const newDocsDir = path.resolve(CWD, 'docs');
    if (nativeFs.existsSync(backupDocsDir)) {
      await fs.copy(backupDocsDir, newDocsDir);
      TUI.step('Migrated documentation content', 'DONE');
    } else {
      await fs.ensureDir(newDocsDir);
      TUI.step('Created new docs directory', 'DONE');
    }

    const backupPublicDir = path.resolve(backupDir, 'public');
    if (nativeFs.existsSync(backupPublicDir)) {
      await fs.copy(backupPublicDir, path.resolve(CWD, 'static'));
      TUI.step('Migrated public assets', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'starlight');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Starlight components/asides in ${stats.syntaxConverted} file(s)`, 'DONE');
    }
    if (stats.usesMdx) {
      docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Astro Starlight migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('starlight-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 5. MINTLIFY (docs.json v1/v2 & legacy mint.json)
  // =========================================================================
  } else if (selectedSource === 'mintlify') {
    TUI.section('Mintlify Migration');
    const docsJsonPath = path.resolve(CWD, 'docs.json');
    const mintJsonPath = path.resolve(CWD, 'mint.json');
    const activeConfigPath = nativeFs.existsSync(docsJsonPath)
      ? docsJsonPath
      : nativeFs.existsSync(mintJsonPath)
        ? mintJsonPath
        : '';

    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'docs.json or mint.json not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'mintlify-backup');
    let mintConfig: any = {};
    try {
      mintConfig = JSON.parse(await nativeFs.promises.readFile(activeConfigPath, 'utf8'));
    } catch (e: any) {
      TUI.error('Invalid Mintlify config', `Failed to parse ${path.basename(activeConfigPath)}: ${e.message}`);
      process.exit(1);
    }

    const title = mintConfig.name || 'Docmd Site';
    const docmdConfig: any = {
      title,
      src: 'docs',
      out: 'site',
      theme: { appearance: 'system' },
      plugins: { mdx: true },
    };
    if (typeof mintConfig.favicon === 'string') {
      docmdConfig.favicon = mintConfig.favicon.replace(/^\//, '');
    }
    if (mintConfig.logo && typeof mintConfig.logo === 'object') {
      docmdConfig.logo = {
        light: typeof mintConfig.logo.light === 'string' ? mintConfig.logo.light.replace(/^\//, '') : undefined,
        dark: typeof mintConfig.logo.dark === 'string' ? mintConfig.logo.dark.replace(/^\//, '') : undefined,
      };
    }
    const nav = parseMintlifyNav(mintConfig.navigation);
    if (nav.length > 0) docmdConfig.navigation = nav;
    if (mintConfig.openapi) {
      docmdConfig.plugins.openapi = { spec: Array.isArray(mintConfig.openapi) ? mintConfig.openapi[0] : mintConfig.openapi };
    }

    if (dryRun) {
      await printAndExitDryRun('Mintlify', 'mintlify-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(backupDir, newDocsDir, {
      skipDirs: new Set(['node_modules', '.git', 'logo', 'images', 'public', 'static']),
      skipFiles: new Set(['readme.md', 'agents.md', 'license', 'docs.json', 'mint.json', '.mintignore']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    // Bring root static assets (`logo/`, `images/`, `favicon.*`) into `static/` so root paths keep working
    const staticDest = path.resolve(CWD, 'static');
    let copiedAssets = false;
    for (const assetDir of ['logo', 'images', 'public', 'static']) {
      const p = path.resolve(backupDir, assetDir);
      if (nativeFs.existsSync(p)) {
        const destSub = (assetDir === 'public' || assetDir === 'static') ? staticDest : path.join(staticDest, assetDir);
        await fs.copy(p, destSub);
        copiedAssets = true;
      }
    }
    for (const entry of await nativeFs.promises.readdir(backupDir)) {
      if (/^favicon\./i.test(entry)) {
        await fs.ensureDir(staticDest);
        await fs.copy(path.join(backupDir, entry), path.join(staticDest, entry));
        copiedAssets = true;
      }
    }
    if (copiedAssets) TUI.step('Migrated logos, images, and favicon to static/', 'DONE');

    const stats = await processMigratedDocs(newDocsDir, 'mintlify');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Mintlify JSX callouts/cards in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Mintlify migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('mintlify-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 6. GITBOOK (.gitbook.yaml & SUMMARY.md)
  // =========================================================================
  } else if (selectedSource === 'gitbook') {
    TUI.section('GitBook Migration');
    const gbYaml = nativeFs.existsSync(path.resolve(CWD, '.gitbook.yaml'))
      ? path.resolve(CWD, '.gitbook.yaml')
      : nativeFs.existsSync(path.resolve(CWD, '.gitbook.yml'))
        ? path.resolve(CWD, '.gitbook.yml')
        : '';

    let rootRel = '.';
    if (gbYaml) {
      const rawGb = await nativeFs.promises.readFile(gbYaml, 'utf8');
      const rootMatch = rawGb.match(/^root:\s*['"]?([^'"\n]+)['"]?/m);
      if (rootMatch) rootRel = stripTrailingSlashes(rootMatch[1].trim().replace(/^\.\//, '')) || '.';
    }

    const summaryCandidate = path.resolve(CWD, rootRel, 'SUMMARY.md');
    if (!gbYaml && !nativeFs.existsSync(summaryCandidate)) {
      TUI.error('Missing configuration', '.gitbook.yaml or SUMMARY.md not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'gitbook-backup');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    const readmeCandidate = path.resolve(CWD, rootRel, 'README.md');
    if (nativeFs.existsSync(readmeCandidate)) {
      const h1 = (await nativeFs.promises.readFile(readmeCandidate, 'utf8')).match(/^#\s+(.+)$/m);
      if (h1) title = h1[1].trim();
    }

    let nav: any[] = [];
    if (nativeFs.existsSync(summaryCandidate)) {
      nav = parseMarkdownSummaryNav(await nativeFs.promises.readFile(summaryCandidate, 'utf8'));
    }

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('GitBook', 'gitbook-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const srcRoot = path.resolve(backupDir, rootRel);
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(srcRoot, newDocsDir, {
      skipDirs: new Set(['node_modules', '.git', '.gitbook']),
      skipFiles: new Set(['summary.md', '.gitbook.yaml', '.gitbook.yml']),
      onlyMarkdown: true,
    });
    if (nativeFs.existsSync(path.join(newDocsDir, 'README.md')) && !nativeFs.existsSync(path.join(newDocsDir, 'index.md'))) {
      await nativeFs.promises.rename(path.join(newDocsDir, 'README.md'), path.join(newDocsDir, 'index.md'));
    }
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    const gbAssets = path.resolve(srcRoot, '.gitbook/assets');
    if (nativeFs.existsSync(gbAssets)) {
      await fs.copy(gbAssets, path.resolve(CWD, 'static/assets'));
      TUI.step('Migrated .gitbook/assets/ to static/assets/', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'gitbook');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted GitBook hints in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('GitBook migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('gitbook-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 7. NEXTRA (v2/v3 pages/ & v4 content/)
  // =========================================================================
  } else if (selectedSource === 'nextra') {
    TUI.section('Nextra Migration');
    let themeConfigPath = '';
    for (const f of ['theme.config.tsx', 'theme.config.jsx', 'theme.config.ts', 'theme.config.js']) {
      const p = path.resolve(CWD, f);
      if (nativeFs.existsSync(p)) { themeConfigPath = p; break; }
    }
    const contentSourceRel = nativeFs.existsSync(path.resolve(CWD, 'content'))
      ? 'content'
      : nativeFs.existsSync(path.resolve(CWD, 'pages'))
        ? 'pages'
        : nativeFs.existsSync(path.resolve(CWD, 'src/pages'))
          ? 'src/pages'
          : '';

    if (!themeConfigPath && !contentSourceRel) {
      TUI.error('Missing configuration', 'Nextra theme.config or pages/content directory not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'nextra-backup');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    if (themeConfigPath) {
      const rawTheme = await nativeFs.promises.readFile(themeConfigPath, 'utf8');
      const spanMatch = rawTheme.match(/logo:\s*<span[^>]*>([^<]+)<\/span>/);
      const strLogoMatch = rawTheme.match(/logo:\s*['"]([^'"]+)['"]/);
      if (spanMatch) title = spanMatch[1].trim();
      else if (strLogoMatch) title = strLogoMatch[1].trim();
    }

    const nav = contentSourceRel ? parseMetaJsonNav(path.resolve(CWD, contentSourceRel)) : [];
    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' }, plugins: { mdx: true } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('Nextra', 'nextra-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = contentSourceRel
      ? await copyDocsFiltered(path.resolve(backupDir, contentSourceRel), newDocsDir, {
          skipDirs: new Set(['api', 'node_modules', '.git']),
          skipFiles: new Set(['_meta.json', '_meta.js', '_meta.ts', '_app.tsx', '_app.js', '_document.tsx', '_document.js']),
          onlyMarkdown: true,
        })
      : 0;
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    const backupPublic = path.resolve(backupDir, 'public');
    if (nativeFs.existsSync(backupPublic)) {
      await fs.copy(backupPublic, path.resolve(CWD, 'static'));
      TUI.step('Migrated public/ assets to static/', 'DONE');
    }

    await processMigratedDocs(newDocsDir, 'nextra');
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Nextra migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('nextra-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 8. FUMADOCS (source.config + content/docs + meta.json)
  // =========================================================================
  } else if (selectedSource === 'fumadocs') {
    TUI.section('Fumadocs Migration');
    const contentDocsDir = path.resolve(CWD, 'content/docs');
    const hasSourceConfig =
      nativeFs.existsSync(path.resolve(CWD, 'source.config.ts')) ||
      nativeFs.existsSync(path.resolve(CWD, 'source.config.mjs')) ||
      nativeFs.existsSync(path.resolve(CWD, 'source.config.js'));

    if (!hasSourceConfig && !nativeFs.existsSync(contentDocsDir)) {
      TUI.error('Missing configuration', 'source.config.ts or content/docs/ not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'fumadocs-backup');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    for (const layoutFile of ['lib/layout.shared.tsx', 'app/layout.config.tsx', 'lib/shared.ts']) {
      const lp = path.resolve(CWD, layoutFile);
      if (nativeFs.existsSync(lp)) {
        const rawL = await nativeFs.promises.readFile(lp, 'utf8');
        const tm = rawL.match(/title:\s*['"]([^'"]+)['"]/);
        if (tm) { title = tm[1]; break; }
      }
    }

    const nav = parseMetaJsonNav(contentDocsDir);
    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' }, plugins: { mdx: true } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('Fumadocs', 'fumadocs-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(path.resolve(backupDir, 'content/docs'), newDocsDir, {
      skipFiles: new Set(['meta.json']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    const backupPublic = path.resolve(backupDir, 'public');
    if (nativeFs.existsSync(backupPublic)) {
      await fs.copy(backupPublic, path.resolve(CWD, 'static'));
      TUI.step('Migrated public/ assets to static/', 'DONE');
    }

    await processMigratedDocs(newDocsDir, 'fumadocs');
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Fumadocs migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('fumadocs-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 9. VOCS (vocs.config + docs/pages or src/pages)
  // =========================================================================
  } else if (selectedSource === 'vocs') {
    TUI.section('Vocs Migration');
    let activeConfigPath = '';
    for (const f of ['vocs.config.ts', 'vocs.config.tsx', 'vocs.config.js', 'vocs.config.mjs']) {
      const p = path.resolve(CWD, f);
      if (nativeFs.existsSync(p)) { activeConfigPath = p; break; }
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'vocs.config.ts or vocs.config.tsx not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'vocs-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    const titleMatch = rawConfig.match(/\btitle:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    const descMatch = rawConfig.match(/\bdescription:\s*['"]([^'"]+)['"]/);
    if (descMatch) docmdConfig.description = descMatch[1];

    if (dryRun) {
      await printAndExitDryRun('Vocs', 'vocs-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const pagesDir = nativeFs.existsSync(path.resolve(backupDir, 'docs/pages'))
      ? path.resolve(backupDir, 'docs/pages')
      : path.resolve(backupDir, 'src/pages');
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(pagesDir, newDocsDir, { onlyMarkdown: true });
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    for (const pubRel of ['docs/public', 'public']) {
      const pubDir = path.resolve(backupDir, pubRel);
      if (nativeFs.existsSync(pubDir)) {
        await fs.copy(pubDir, path.resolve(CWD, 'static'));
        TUI.step(`Migrated ${pubRel}/ assets to static/`, 'DONE');
        break;
      }
    }

    const stats = await processMigratedDocs(newDocsDir, 'vocs');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Vocs callouts in ${stats.syntaxConverted} file(s)`, 'DONE');
    }
    if (stats.usesMdx) {
      docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Vocs migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('vocs-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 10. RSPRESS (rspress.config + docs/ + _meta.json)
  // =========================================================================
  } else if (selectedSource === 'rspress') {
    TUI.section('Rspress Migration');
    let activeConfigPath = '';
    for (const f of ['rspress.config.ts', 'rspress.config.js', 'rspress.config.mjs']) {
      const p = path.resolve(CWD, f);
      if (nativeFs.existsSync(p)) { activeConfigPath = p; break; }
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'rspress.config.ts or rspress.config.js not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'rspress-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    const titleMatch = rawConfig.match(/\btitle:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    const iconMatch = rawConfig.match(/\bicon:\s*['"]([^'"]+)['"]/);
    if (iconMatch) docmdConfig.favicon = iconMatch[1].replace(/^\//, '');

    const rootDocsDir = path.resolve(CWD, 'docs');
    const nav = parseMetaJsonNav(rootDocsDir);
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('Rspress', 'rspress-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const backupDocsDir = path.resolve(backupDir, 'docs');
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(backupDocsDir, newDocsDir, {
      skipDirs: new Set(['public', 'node_modules', '.git']),
      skipFiles: new Set(['_meta.json', '_nav.json']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    const backupPublic = path.resolve(backupDocsDir, 'public');
    if (nativeFs.existsSync(backupPublic)) {
      await fs.copy(backupPublic, path.resolve(CWD, 'static'));
      TUI.step('Migrated docs/public/ assets to static/', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'rspress');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Rspress containers in ${stats.syntaxConverted} file(s)`, 'DONE');
    }
    if (stats.usesMdx) {
      docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Rspress migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('rspress-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 11. DOCSIFY (index.html + _sidebar.md + README.md)
  // =========================================================================
  } else if (selectedSource === 'docsify') {
    TUI.section('Docsify Migration');
    const indexHtmlPath = path.resolve(CWD, 'index.html');
    if (!nativeFs.existsSync(indexHtmlPath)) {
      TUI.error('Missing configuration', 'Docsify index.html not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'docsify-backup');
    const rawHtml = await nativeFs.promises.readFile(indexHtmlPath, 'utf8');
    let title = 'Docmd Site';
    const nameMatch = rawHtml.match(/\bname\s*:\s*['"]([^'"]+)['"]/);
    const htmlTitleMatch = rawHtml.match(/<title>([^<]+)<\/title>/i);
    if (nameMatch && nameMatch[1].trim()) title = nameMatch[1].trim();
    else if (htmlTitleMatch && htmlTitleMatch[1].trim() && htmlTitleMatch[1].trim() !== 'Document') {
      title = htmlTitleMatch[1].trim();
    }

    const sidebarPath = path.resolve(CWD, '_sidebar.md');
    const nav = nativeFs.existsSync(sidebarPath)
      ? parseMarkdownSummaryNav(await nativeFs.promises.readFile(sidebarPath, 'utf8'))
      : [];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('Docsify', 'docsify-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(backupDir, newDocsDir, {
      skipFiles: new Set(['_sidebar.md', '_navbar.md', '_coverpage.md', 'index.html', '.nojekyll']),
      onlyMarkdown: true,
    });
    if (nativeFs.existsSync(path.join(newDocsDir, 'README.md')) && !nativeFs.existsSync(path.join(newDocsDir, 'index.md'))) {
      await nativeFs.promises.rename(path.join(newDocsDir, 'README.md'), path.join(newDocsDir, 'index.md'));
    }
    TUI.step(`Migrated ${copied} documentation page(s)`, 'DONE');

    const stats = await processMigratedDocs(newDocsDir, 'docsify');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Docsify callouts in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Docsify migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('docsify-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 12. MDBOOK (book.toml + src/SUMMARY.md)
  // =========================================================================
  } else if (selectedSource === 'mdbook') {
    TUI.section('mdBook Migration');
    const bookTomlPath = path.resolve(CWD, 'book.toml');
    if (!nativeFs.existsSync(bookTomlPath)) {
      TUI.error('Missing configuration', 'book.toml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'mdbook-backup');
    const rawToml = await nativeFs.promises.readFile(bookTomlPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawToml.match(/^\s*title\s*=\s*["']([^"']+)["']/m);
    if (titleMatch) title = titleMatch[1].trim();

    let srcRel = 'src';
    const srcMatch = rawToml.match(/^\s*src\s*=\s*["']([^"']+)["']/m);
    if (srcMatch) srcRel = srcMatch[1].trim();

    const summaryPath = path.resolve(CWD, srcRel, 'SUMMARY.md');
    const nav = nativeFs.existsSync(summaryPath)
      ? parseMarkdownSummaryNav(await nativeFs.promises.readFile(summaryPath, 'utf8'))
      : [];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('mdBook', 'mdbook-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(path.resolve(backupDir, srcRel), newDocsDir, {
      skipFiles: new Set(['summary.md']),
      onlyMarkdown: false,
    });
    if (!nativeFs.existsSync(path.join(newDocsDir, 'index.md')) && nav[0]?.path) {
      // If mdBook had chapter_1.md as first chapter and no index.md, create a clean index or keep auto-nav
      if (nativeFs.existsSync(path.join(newDocsDir, 'README.md'))) {
        await nativeFs.promises.rename(path.join(newDocsDir, 'README.md'), path.join(newDocsDir, 'index.md'));
      }
    }
    TUI.step(`Migrated ${copied} mdBook chapter(s)`, 'DONE');

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('mdBook migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('mdbook-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 13. HUGO (Docsy / Hextra / Hugo Book)
  // =========================================================================
  } else if (selectedSource === 'hugo') {
    TUI.section('Hugo Migration');
    let activeConfigPath = '';
    for (const f of ['hugo.toml', 'hugo.yaml', 'hugo.yml', 'hugo.json', 'config.toml', 'config.yaml']) {
      const p = path.resolve(CWD, f);
      if (nativeFs.existsSync(p)) { activeConfigPath = p; break; }
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', 'hugo.toml, hugo.yaml, or config.toml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'hugo-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/^\s*title\s*[:=]\s*["']([^"']+)["']/m);
    if (titleMatch) title = titleMatch[1].trim();

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    const baseUrlMatch = rawConfig.match(/^\s*baseURL\s*[:=]\s*["'](https?:\/\/[^"']+)["']/mi);
    if (baseUrlMatch) docmdConfig.url = baseUrlMatch[1].trim();

    if (dryRun) {
      await printAndExitDryRun('Hugo', 'hugo-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const contentDir = nativeFs.existsSync(path.resolve(backupDir, 'content/docs'))
      ? path.resolve(backupDir, 'content/docs')
      : path.resolve(backupDir, 'content');
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(contentDir, newDocsDir, {
      onlyMarkdown: true,
      renameUnderscoreIndex: true,
    });
    TUI.step(`Migrated ${copied} Hugo documentation page(s)`, 'DONE');

    const backupStatic = path.resolve(backupDir, 'static');
    if (nativeFs.existsSync(backupStatic)) {
      await fs.copy(backupStatic, path.resolve(CWD, 'static'));
      TUI.step('Migrated static/ assets', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'hugo');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted Hugo shortcodes in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Hugo migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('hugo-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 14. README.IO (Markdown exports + _order.yaml)
  // =========================================================================
  } else if (selectedSource === 'readme') {
    TUI.section('ReadMe Migration');
    const orderRoot = nativeFs.existsSync(path.resolve(CWD, 'docs/_order.yaml'))
      ? path.resolve(CWD, 'docs')
      : nativeFs.existsSync(path.resolve(CWD, '_order.yaml'))
        ? CWD
        : nativeFs.existsSync(path.resolve(CWD, 'docs'))
          ? path.resolve(CWD, 'docs')
          : '';

    if (!orderRoot) {
      TUI.error('Missing configuration', 'ReadMe _order.yaml or docs/ export directory not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'readme-backup');
    const title = readPackageNameFallback(CWD, 'Docmd Site');
    const orderFile = path.join(orderRoot, '_order.yaml');
    const nav: any[] = [];
    if (nativeFs.existsSync(orderFile)) {
      const rawOrder = await nativeFs.promises.readFile(orderFile, 'utf8');
      for (const line of rawOrder.split(/\r?\n/)) {
        const m = line.match(/^\s*-\s+(.+?)\s*$/);
        if (m) {
          const slug = m[1].replace(/^['"]|['"]$/g, '').trim();
          if (slug) nav.push({ title: humanizeSlug(slug), path: toNavPath(slug) });
        }
      }
    }

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('ReadMe', 'readme-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const srcFromBackup = orderRoot === CWD ? backupDir : path.resolve(backupDir, path.relative(CWD, orderRoot));
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(srcFromBackup, newDocsDir, {
      skipFiles: new Set(['_order.yaml', '_order.yml']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} ReadMe page(s)`, 'DONE');

    const stats = await processMigratedDocs(newDocsDir, 'readme', readmeFrontmatterHook);
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted ReadMe callouts/frontmatter in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('ReadMe migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('readme-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 15. FERN (fern/docs.yml or docs.yml)
  // =========================================================================
  } else if (selectedSource === 'fern') {
    TUI.section('Fern Migration');
    const fernDocsYml = nativeFs.existsSync(path.resolve(CWD, 'fern/docs.yml'))
      ? path.resolve(CWD, 'fern/docs.yml')
      : path.resolve(CWD, 'docs.yml');
    if (!nativeFs.existsSync(fernDocsYml)) {
      TUI.error('Missing configuration', 'fern/docs.yml or docs.yml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'fern-backup');
    const rawYml = await nativeFs.promises.readFile(fernDocsYml, 'utf8');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    const titleMatch = rawYml.match(/^\s*title:\s*['"]?([^'"\n]+)['"]?/m);
    if (titleMatch) title = titleMatch[1].trim();

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' }, plugins: { mdx: true } };
    if (dryRun) {
      await printAndExitDryRun('Fern', 'fern-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const fernRoot = nativeFs.existsSync(path.resolve(backupDir, 'fern')) ? path.resolve(backupDir, 'fern') : backupDir;
    const pagesSrc = nativeFs.existsSync(path.join(fernRoot, 'pages')) ? path.join(fernRoot, 'pages') : fernRoot;
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(pagesSrc, newDocsDir, { onlyMarkdown: true });
    TUI.step(`Migrated ${copied} Fern page(s)`, 'DONE');

    const fernAssets = path.join(fernRoot, 'assets');
    if (nativeFs.existsSync(fernAssets)) {
      await fs.copy(fernAssets, path.resolve(CWD, 'static/assets'));
      TUI.step('Migrated fern/assets/ to static/assets/', 'DONE');
    }

    await processMigratedDocs(newDocsDir, 'fern');
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Fern migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('fern-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 16. REDOCLY (redocly.yaml + sidebars.yaml)
  // =========================================================================
  } else if (selectedSource === 'redocly') {
    TUI.section('Redocly Migration');
    const redoclyCfg = nativeFs.existsSync(path.resolve(CWD, 'redocly.yaml'))
      ? path.resolve(CWD, 'redocly.yaml')
      : path.resolve(CWD, 'redocly.yml');
    if (!nativeFs.existsSync(redoclyCfg)) {
      TUI.error('Missing configuration', 'redocly.yaml or redocly.yml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'redocly-backup');
    const rawYml = await nativeFs.promises.readFile(redoclyCfg, 'utf8');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    const titleMatch = rawYml.match(/^\s*title:\s*['"]?([^'"\n]+)['"]?/m);
    if (titleMatch) title = titleMatch[1].trim();

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (dryRun) {
      await printAndExitDryRun('Redocly', 'redocly-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const srcRoot = nativeFs.existsSync(path.resolve(backupDir, 'docs')) ? path.resolve(backupDir, 'docs') : backupDir;
    const copied = await copyDocsFiltered(srcRoot, newDocsDir, {
      skipFiles: new Set(['readme.md', 'redocly.yaml', 'redocly.yml', 'sidebars.yaml']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} Redocly page(s)`, 'DONE');

    const stats = await processMigratedDocs(newDocsDir, 'redocly');
    if (stats.usesMdx) docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Redocly migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('redocly-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 17. VUEPRESS (.vuepress/config.* or docs/.vuepress/config.*)
  // =========================================================================
  } else if (selectedSource === 'vuepress') {
    TUI.section('VuePress Migration');
    let configDir = '';
    let activeConfigPath = '';
    for (const dir of ['.vuepress', 'docs/.vuepress']) {
      for (const ext of ['js', 'ts', 'mjs']) {
        const p = path.resolve(CWD, `${dir}/config.${ext}`);
        if (nativeFs.existsSync(p)) { configDir = dir; activeConfigPath = p; break; }
      }
      if (activeConfigPath) break;
    }
    if (!activeConfigPath) {
      TUI.error('Missing configuration', '.vuepress/config.[js|ts|mjs] not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'vuepress-backup');
    const rawConfig = await nativeFs.promises.readFile(activeConfigPath, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawConfig.match(/\btitle:\s*['"]([^'"]+)['"]/);
    if (titleMatch) title = titleMatch[1];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (dryRun) {
      await printAndExitDryRun('VuePress', 'vuepress-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const srcRoot = configDir === '.vuepress' ? backupDir : path.resolve(backupDir, 'docs');
    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(srcRoot, newDocsDir, {
      skipDirs: new Set(['.vuepress', 'node_modules', '.git', 'dist']),
      onlyMarkdown: true,
    });
    if (nativeFs.existsSync(path.join(newDocsDir, 'README.md')) && !nativeFs.existsSync(path.join(newDocsDir, 'index.md'))) {
      await nativeFs.promises.rename(path.join(newDocsDir, 'README.md'), path.join(newDocsDir, 'index.md'));
    }
    TUI.step(`Migrated ${copied} VuePress page(s)`, 'DONE');

    const vpPublic = path.resolve(backupDir, configDir, 'public');
    if (nativeFs.existsSync(vpPublic)) {
      await fs.copy(vpPublic, path.resolve(CWD, 'static'));
      TUI.step('Migrated .vuepress/public/ to static/', 'DONE');
    }

    await processMigratedDocs(newDocsDir, 'vuepress');
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('VuePress migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('vuepress-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 18. DOCUS (Nuxt Docus — content/ + app.config.ts)
  // =========================================================================
  } else if (selectedSource === 'docus') {
    TUI.section('Docus Migration');
    const contentDir = path.resolve(CWD, 'content');
    if (!nativeFs.existsSync(contentDir)) {
      TUI.error('Missing configuration', 'Docus content/ directory not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'docus-backup');
    let title = readPackageNameFallback(CWD, 'Docmd Site');
    for (const cfgFile of ['app.config.ts', 'nuxt.config.ts', 'nuxt.config.js']) {
      const p = path.resolve(CWD, cfgFile);
      if (nativeFs.existsSync(p)) {
        const raw = await nativeFs.promises.readFile(p, 'utf8');
        const tm = raw.match(/\btitle:\s*['"]([^'"]+)['"]/);
        if (tm) { title = tm[1]; break; }
      }
    }

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (dryRun) {
      await printAndExitDryRun('Docus', 'docus-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(path.resolve(backupDir, 'content'), newDocsDir, {
      skipFiles: new Set(['_dir.yml', '_dir.yaml']),
      onlyMarkdown: true,
    });
    TUI.step(`Migrated ${copied} Docus page(s)`, 'DONE');

    const pubDir = path.resolve(backupDir, 'public');
    if (nativeFs.existsSync(pubDir)) {
      await fs.copy(pubDir, path.resolve(CWD, 'static'));
      TUI.step('Migrated public/ assets to static/', 'DONE');
    }

    const stats = await processMigratedDocs(newDocsDir, 'docus');
    if (stats.usesMdx) docmdConfig.plugins = { ...(docmdConfig.plugins || {}), mdx: true };
    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Docus migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('docus-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 19. JEKYLL / JUST THE DOCS (_config.yml)
  // =========================================================================
  } else if (selectedSource === 'jekyll') {
    TUI.section('Jekyll Migration');
    const jekyllCfg = nativeFs.existsSync(path.resolve(CWD, '_config.yml'))
      ? path.resolve(CWD, '_config.yml')
      : path.resolve(CWD, '_config.yaml');
    if (!nativeFs.existsSync(jekyllCfg)) {
      TUI.error('Missing configuration', '_config.yml not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'jekyll-backup');
    const rawYml = await nativeFs.promises.readFile(jekyllCfg, 'utf8');
    let title = 'Docmd Site';
    const titleMatch = rawYml.match(/^\s*title:\s*['"]?([^'"\n]+)['"]?/m);
    if (titleMatch) title = titleMatch[1].trim();

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    const urlMatch = rawYml.match(/^\s*url:\s*['"]?(https?:\/\/[^'"\n]+)['"]?/m);
    if (urlMatch) docmdConfig.url = urlMatch[1].trim();

    if (dryRun) {
      await printAndExitDryRun('Jekyll', 'jekyll-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const srcRoot = nativeFs.existsSync(path.resolve(backupDir, 'docs')) ? path.resolve(backupDir, 'docs') : backupDir;
    const copied = await copyDocsFiltered(srcRoot, newDocsDir, {
      skipDirs: new Set(['_site', '_layouts', '_includes', '_sass', '_data', 'assets', 'node_modules', '.git']),
      skipFiles: new Set(['gemfile', 'gemfile.lock', '_config.yml', '_config.yaml']),
      onlyMarkdown: true,
    });
    if (nativeFs.existsSync(path.join(backupDir, 'index.md')) && !nativeFs.existsSync(path.join(newDocsDir, 'index.md'))) {
      await fs.copy(path.join(backupDir, 'index.md'), path.join(newDocsDir, 'index.md'));
    }
    TUI.step(`Migrated ${copied} Jekyll page(s)`, 'DONE');

    const assetsDir = path.resolve(backupDir, 'assets');
    if (nativeFs.existsSync(assetsDir)) {
      await fs.copy(assetsDir, path.resolve(CWD, 'static/assets'));
      TUI.step('Migrated assets/ to static/assets/', 'DONE');
    }

    await processMigratedDocs(newDocsDir, 'jekyll', (raw) => {
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!m) return { content: raw, changed: false };
      let changed = false;
      const lines = m[1].split('\n').map((l) => {
        const s = l.replace(/\r$/, '');
        const noMatch = s.match(/^(\s*)nav_order\s*:\s*(.*)$/);
        if (noMatch) { changed = true; return `${noMatch[1]}order: ${noMatch[2]}`; }
        if (/^\s*layout\s*:/.test(s)) { changed = true; return null; }
        return s;
      }).filter((x) => x !== null) as string[];
      if (!changed) return { content: raw, changed: false };
      return { content: raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, `---\n${lines.join('\n')}\n---`), changed: true };
    });

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('Jekyll migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('jekyll-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // 20. GITHUB WIKI (Home.md + _Sidebar.md + [[Wiki Links]])
  // =========================================================================
  } else if (selectedSource === 'github-wiki') {
    TUI.section('GitHub Wiki Migration');
    const hasWikiFiles = nativeFs.existsSync(path.resolve(CWD, 'Home.md')) || nativeFs.existsSync(path.resolve(CWD, '_Sidebar.md'));
    if (!hasWikiFiles) {
      TUI.error('Missing configuration', 'GitHub Wiki Home.md or _Sidebar.md not found.');
      process.exit(1);
    }

    const backupDir = path.resolve(CWD, 'github-wiki-backup');
    let title = readPackageNameFallback(CWD, 'Wiki Docs');
    const homePath = path.resolve(CWD, 'Home.md');
    if (nativeFs.existsSync(homePath)) {
      const h1 = (await nativeFs.promises.readFile(homePath, 'utf8')).match(/^#\s+(.+)$/m);
      if (h1) title = h1[1].trim();
    }

    const sidebarPath = path.resolve(CWD, '_Sidebar.md');
    const nav = nativeFs.existsSync(sidebarPath)
      ? parseMarkdownSummaryNav(await nativeFs.promises.readFile(sidebarPath, 'utf8'))
      : [];

    const docmdConfig: any = { title, src: 'docs', out: 'site', theme: { appearance: 'system' } };
    if (nav.length > 0) docmdConfig.navigation = nav;

    if (dryRun) {
      await printAndExitDryRun('GitHub Wiki', 'github-wiki-backup', docmdConfig);
      return;
    }

    await fs.ensureDir(backupDir);
    await moveFilesToBackup(backupDir);
    TUI.step('Created backup directory', 'DONE');

    const newDocsDir = path.resolve(CWD, 'docs');
    const copied = await copyDocsFiltered(backupDir, newDocsDir, {
      skipFiles: new Set(['_sidebar.md', '_footer.md', '_header.md']),
      onlyMarkdown: true,
    });
    if (nativeFs.existsSync(path.join(newDocsDir, 'Home.md')) && !nativeFs.existsSync(path.join(newDocsDir, 'index.md'))) {
      await nativeFs.promises.rename(path.join(newDocsDir, 'Home.md'), path.join(newDocsDir, 'index.md'));
    }
    TUI.step(`Migrated ${copied} GitHub Wiki page(s)`, 'DONE');

    const stats = await processMigratedDocs(newDocsDir, 'github-wiki');
    if (stats.syntaxConverted > 0) {
      TUI.step(`Converted [[Wiki Links]] in ${stats.syntaxConverted} file(s)`, 'DONE');
    }

    await nativeFs.promises.writeFile(path.resolve(CWD, 'docmd.config.js'), serializeConfig(docmdConfig));
    TUI.step('Generated docmd.config.js', 'DONE');

    TUI.footer();
    TUI.success('GitHub Wiki migration complete.');
    TUI.info(`Original files moved to: ${TUI.cyan('github-wiki-backup/')}`);
    TUI.info(`Run ${TUI.cyan('docmd dev')} to preview your site.`);

  // =========================================================================
  // LEGACY DOCMD CONFIG UPGRADE (`--upgrade`)
  // =========================================================================
  } else if (options.upgrade) {
    TUI.section('Upgrading Configuration');

    const jsonPath = path.resolve(CWD, 'docmd.config.json');
    const jsPath = path.resolve(CWD, 'docmd.config.js');
    const tsPath = path.resolve(CWD, 'docmd.config.ts');

    let activePath = '';
    let format: 'json' | 'js' | 'ts' = 'json';

    if (nativeFs.existsSync(jsonPath)) {
      activePath = jsonPath;
      format = 'json';
    } else if (nativeFs.existsSync(jsPath)) {
      activePath = jsPath;
      format = 'js';
    } else if (nativeFs.existsSync(tsPath)) {
      activePath = tsPath;
      format = 'ts';
    }

    if (!activePath) {
      TUI.error('Upgrade Failed', 'No docmd configuration file (docmd.config.json/js/ts) found in current directory.');
      process.exit(1);
    }

    TUI.step(`Found configuration: ${TUI.cyan(path.basename(activePath))}`, 'WAIT');

    try {
      const raw = await nativeFs.promises.readFile(activePath, 'utf8');
      let configObj: any = {};
      let isUpgraded = false;

      if (format === 'json') {
        configObj = JSON.parse(raw);
      } else {
        const module = await import(`file://${activePath}`);
        configObj = module.default || {};
      }

      if (configObj.projects && Array.isArray(configObj.projects) && !configObj.workspace) {
        configObj.workspace = {
          projects: configObj.projects,
          switcher: { enabled: true, position: 'sidebar-top' }
        };
        delete configObj.projects;
        isUpgraded = true;
        TUI.step('Upgraded legacy top-level "projects" to "workspace" schema.', 'DONE');
      }

      if (configObj.siteTitle && !configObj.title) {
        configObj.title = configObj.siteTitle;
        delete configObj.siteTitle;
        isUpgraded = true;
        TUI.step('Upgraded "siteTitle" to "title".', 'DONE');
      }

      if (configObj.siteUrl && !configObj.url) {
        configObj.url = configObj.siteUrl;
        delete configObj.siteUrl;
        isUpgraded = true;
        TUI.step('Upgraded "siteUrl" to "url".', 'DONE');
      }
      if (configObj.baseUrl && !configObj.url) {
        configObj.url = configObj.baseUrl;
        delete configObj.baseUrl;
        isUpgraded = true;
        TUI.step('Upgraded "baseUrl" to "url".', 'DONE');
      }

      if (configObj.srcDir && !configObj.src) {
        configObj.src = configObj.srcDir;
        delete configObj.srcDir;
        isUpgraded = true;
        TUI.step('Upgraded "srcDir" to "src".', 'DONE');
      }

      if (configObj.outputDir && !configObj.out) {
        configObj.out = configObj.outputDir;
        delete configObj.outputDir;
        isUpgraded = true;
        TUI.step('Upgraded "outputDir" to "out".', 'DONE');
      }

      if (configObj.defaultLocale) {
        configObj.i18n = configObj.i18n || {};
        configObj.i18n.default = configObj.defaultLocale;
        delete configObj.defaultLocale;
        isUpgraded = true;
        TUI.step('Upgraded "defaultLocale" to "i18n.default".', 'DONE');
      }

      if (configObj.source && !configObj.src) {
        configObj.src = configObj.source;
        delete configObj.source;
        isUpgraded = true;
        TUI.step('Upgraded "source" to "src".', 'DONE');
      }

      if (configObj.outDir && !configObj.out) {
        configObj.out = configObj.outDir;
        delete configObj.outDir;
        isUpgraded = true;
        TUI.step('Upgraded "outDir" to "out".', 'DONE');
      }

      if (configObj.nav && !configObj.navigation) {
        configObj.navigation = configObj.nav;
        delete configObj.nav;
        isUpgraded = true;
        TUI.step('Upgraded "nav" to "navigation".', 'DONE');
      }

      if (typeof configObj.search === 'boolean' && !configObj.plugins?.search) {
        configObj.plugins = configObj.plugins || {};
        configObj.plugins.search = configObj.search === true ? {} : { enabled: false };
        delete configObj.search;
        isUpgraded = true;
        TUI.step('Upgraded top-level "search" to "plugins.search".', 'DONE');
      }

      if (configObj.sidebar && !configObj.layout?.sidebar) {
        configObj.layout = configObj.layout || {};
        configObj.layout.sidebar = configObj.sidebar;
        delete configObj.sidebar;
        isUpgraded = true;
        TUI.step('Upgraded top-level "sidebar" to "layout.sidebar".', 'DONE');
      }

      if (configObj.theme?.enableModeToggle !== undefined) {
        configObj.optionsMenu = configObj.optionsMenu || {};
        configObj.optionsMenu.components = configObj.optionsMenu.components || {};
        configObj.optionsMenu.components.themeSwitch = configObj.theme.enableModeToggle !== false;
        delete configObj.theme.enableModeToggle;
        isUpgraded = true;
        TUI.step('Upgraded "theme.enableModeToggle" to "optionsMenu.components.themeSwitch".', 'DONE');
      }

      if (configObj.theme?.positionMode && !configObj.optionsMenu?.position) {
        configObj.optionsMenu = configObj.optionsMenu || {};
        configObj.optionsMenu.position = configObj.theme.positionMode === 'bottom' ? 'sidebar-bottom' : 'sidebar-top';
        delete configObj.theme.positionMode;
        isUpgraded = true;
        TUI.step('Upgraded "theme.positionMode" to "optionsMenu.position".', 'DONE');
      }

      if (configObj.theme?.defaultMode && !configObj.theme?.appearance) {
        configObj.theme.appearance = configObj.theme.defaultMode;
        delete configObj.theme.defaultMode;
        isUpgraded = true;
        TUI.step('Upgraded "theme.defaultMode" to "theme.appearance".', 'DONE');
      }

      if (!isUpgraded) {
        TUI.footer();
        TUI.success('Configuration is already up to date with the latest schema.');
        return;
      }

      if (dryRun) {
        TUI.section('Dry run: config upgrade');
        TUI.item('Config path', activePath);
        TUI.item('Upgraded config', JSON.stringify(configObj, null, 2));
        TUI.footer();
        TUI.info('No changes made. Re-run without --dry-run to apply.');
        return;
      }

      if (format === 'json') {
        await nativeFs.promises.writeFile(activePath, JSON.stringify(configObj, null, 2) + '\n');
      } else {
        let content = serializeConfig(configObj);
        if (format === 'ts') {
          content = `import { UserConfig } from '@docmd/api';\n\nconst config: UserConfig = ${JSON.stringify(configObj, null, 2).replace(/"([a-zA-Z_$][a-zA-Z0-9_$]*)":/g, '$1:')};\n\nexport default config;\n`;
        }
        await nativeFs.promises.writeFile(activePath, content);
      }

      TUI.footer();
      TUI.success('Successfully upgraded config file to modern schema.');
    } catch (error: any) {
      TUI.error('Upgrade Error', `Failed to parse or write config file: ${error.message}`);
      process.exit(1);
    }
  }
}
