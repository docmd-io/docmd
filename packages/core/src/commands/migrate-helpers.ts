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
import nativeFs from 'fs';

export type MigrateSourceId =
  | 'docusaurus'
  | 'mkdocs'
  | 'vitepress'
  | 'starlight'
  | 'mintlify'
  | 'gitbook'
  | 'nextra'
  | 'fumadocs'
  | 'vocs'
  | 'rspress'
  | 'docsify'
  | 'mdbook'
  | 'hugo'
  | 'readme'
  | 'fern'
  | 'redocly'
  | 'vuepress'
  | 'docus'
  | 'jekyll'
  | 'github-wiki';

export interface MigrateSourceMeta {
  id: MigrateSourceId;
  flag: string;
  label: string;
  description: string;
}

export const MIGRATE_SOURCES: readonly MigrateSourceMeta[] = [
  { id: 'docusaurus',  flag: '--docusaurus',  label: 'Docusaurus',      description: 'Migrate from Docusaurus (v2/v3/v4)' },
  { id: 'mkdocs',      flag: '--mkdocs',      label: 'MkDocs',          description: 'Migrate from MkDocs / Material for MkDocs' },
  { id: 'vitepress',   flag: '--vitepress',   label: 'VitePress',       description: 'Migrate from VitePress' },
  { id: 'starlight',   flag: '--starlight',   label: 'Astro Starlight', description: 'Migrate from Astro Starlight' },
  { id: 'mintlify',    flag: '--mintlify',    label: 'Mintlify',        description: 'Migrate from Mintlify (docs.json / mint.json)' },
  { id: 'gitbook',     flag: '--gitbook',     label: 'GitBook',         description: 'Migrate from GitBook (.gitbook.yaml / SUMMARY.md)' },
  { id: 'nextra',      flag: '--nextra',      label: 'Nextra',          description: 'Migrate from Nextra (v2/v3/v4)' },
  { id: 'fumadocs',    flag: '--fumadocs',    label: 'Fumadocs',        description: 'Migrate from Fumadocs (content/docs + meta.json)' },
  { id: 'vocs',        flag: '--vocs',        label: 'Vocs',            description: 'Migrate from Vocs (vocs.config)' },
  { id: 'rspress',     flag: '--rspress',     label: 'Rspress',         description: 'Migrate from Rspress (rspress.config + _meta.json)' },
  { id: 'docsify',     flag: '--docsify',     label: 'Docsify',         description: 'Migrate from Docsify (index.html + _sidebar.md)' },
  { id: 'mdbook',      flag: '--mdbook',      label: 'mdBook',          description: 'Migrate from Rust mdBook (book.toml + SUMMARY.md)' },
  { id: 'hugo',        flag: '--hugo',        label: 'Hugo',            description: 'Migrate from Hugo docs (Docsy / Hextra / Book)' },
  { id: 'readme',      flag: '--readme',      label: 'ReadMe',          description: 'Migrate from ReadMe.io Markdown exports' },
  { id: 'fern',        flag: '--fern',        label: 'Fern',            description: 'Migrate from Fern Docs (fern/docs.yml)' },
  { id: 'redocly',     flag: '--redocly',     label: 'Redocly',         description: 'Migrate from Redocly Realm (redocly.yaml + sidebars.yaml)' },
  { id: 'vuepress',    flag: '--vuepress',    label: 'VuePress',        description: 'Migrate from VuePress (.vuepress/config)' },
  { id: 'docus',       flag: '--docus',       label: 'Docus',           description: 'Migrate from Nuxt Docus (content/ + app.config)' },
  { id: 'jekyll',      flag: '--jekyll',      label: 'Jekyll',          description: 'Migrate from Jekyll / Just the Docs (_config.yml)' },
  { id: 'github-wiki', flag: '--github-wiki', label: 'GitHub Wiki',     description: 'Migrate from GitHub Wiki (Home.md + _Sidebar.md)' },
] as const;

export const VALID_MIGRATE_SOURCES = new Set<string>(MIGRATE_SOURCES.map((s) => s.id));

export function formatMigrateHelp(): string {
  const lines: string[] = [
    '',
    'Usage: docmd migrate [source] [options]',
    '',
    'Sources:',
    ...MIGRATE_SOURCES.map((s) => `  ${s.flag.padEnd(16)} ${s.description}`),
    '',
    'Options:',
    '  --from <name>    Specify source by name (e.g. --from mintlify)',
    '  --auto           Auto-detect documentation platform in current directory',
    '  --upgrade        Upgrade legacy docmd configuration to modern schema',
    '  --dry-run        Preview files and config changes without writing',
    '  -h, --help       Show this help message',
    '',
    'Examples:',
    '  docmd migrate --auto --dry-run',
    '  docmd migrate --mintlify',
    '  docmd migrate --from docusaurus',
    '  docmd migrate --upgrade',
  ];
  return lines.join('\n');
}

/**
 * Trim trailing slashes in O(n) without regex backtracking.
 */
export function stripTrailingSlashes(val: string): string {
  let end = val.length;
  while (end > 0 && val.charCodeAt(end - 1) === 47) end--;
  return val.slice(0, end);
}

/**
 * Trim leading slashes in O(n) without regex backtracking.
 */
export function stripLeadingSlashes(val: string): string {
  let start = 0;
  while (start < val.length && val.charCodeAt(start) === 47) start++;
  return val.slice(start);
}

/**
 * Normalise a relative Markdown/MDX path into a clean site-absolute docmd nav path.
 */
export function toNavPath(rawFile: string): string {
  let clean = rawFile.trim().replace(/\\/g, '/');
  if (clean.startsWith('./')) clean = clean.slice(2);
  clean = stripLeadingSlashes(clean);
  clean = clean.replace(/\.(md|mdx|markdown)$/i, '');
  if (clean === 'index' || clean === 'README' || clean === 'readme' || clean === '_index' || clean === '') {
    return '/';
  }
  if (clean.endsWith('/index') || clean.endsWith('/_index')) {
    clean = clean.slice(0, clean.lastIndexOf('/'));
  } else if (clean.toLowerCase().endsWith('/readme')) {
    clean = clean.slice(0, clean.lastIndexOf('/'));
  }
  clean = stripTrailingSlashes(clean);
  return clean ? `/${clean}/` : '/';
}

/**
 * Pretty-print a filename slug into a readable title.
 */
export function humanizeSlug(slug: string): string {
  const base = path.basename(slug).replace(/\.(md|mdx|markdown)$/i, '');
  return base
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Auto-detect which documentation tool exists in `cwd`.
 */
export function detectSourcePlatform(cwd: string): MigrateSourceId | null {
  const exists = (rel: string) => nativeFs.existsSync(path.join(cwd, rel));

  if (exists('docusaurus.config.js') || exists('docusaurus.config.ts') || exists('docusaurus.config.mjs') || exists('docusaurus.config.cjs')) return 'docusaurus';
  if (exists('mkdocs.yml') || exists('mkdocs.yaml')) return 'mkdocs';
  if (
    exists('.vitepress/config.js') || exists('.vitepress/config.ts') || exists('.vitepress/config.mjs') || exists('.vitepress/config.mts') ||
    exists('docs/.vitepress/config.js') || exists('docs/.vitepress/config.ts') || exists('docs/.vitepress/config.mjs') || exists('docs/.vitepress/config.mts')
  ) return 'vitepress';
  if (
    exists('.vuepress/config.js') || exists('.vuepress/config.ts') || exists('.vuepress/config.mjs') ||
    exists('docs/.vuepress/config.js') || exists('docs/.vuepress/config.ts') || exists('docs/.vuepress/config.mjs')
  ) return 'vuepress';
  if (exists('astro.config.mjs') || exists('astro.config.ts') || exists('astro.config.js') || exists('astro.config.cjs')) return 'starlight';
  if (exists('docs.json') || exists('mint.json')) return 'mintlify';
  if (exists('fern/docs.yml') || exists('docs.yml')) return 'fern';
  if (exists('redocly.yaml') || exists('redocly.yml')) return 'redocly';
  if (exists('rspress.config.ts') || exists('rspress.config.js') || exists('rspress.config.mjs')) return 'rspress';
  if (exists('vocs.config.ts') || exists('vocs.config.tsx') || exists('vocs.config.js') || exists('vocs.config.mjs')) return 'vocs';
  if (exists('source.config.ts') || exists('source.config.mjs') || exists('source.config.js')) return 'fumadocs';
  if (exists('theme.config.tsx') || exists('theme.config.jsx') || exists('theme.config.ts') || exists('theme.config.js')) return 'nextra';
  if (exists('next.config.mjs') || exists('next.config.js') || exists('next.config.ts')) {
    if (exists('pages/_meta.json') || exists('content/_meta.js') || exists('content/_meta.json')) return 'nextra';
    if (exists('content/docs')) return 'fumadocs';
  }
  if (exists('nuxt.config.ts') || exists('nuxt.config.js') || (exists('app.config.ts') && exists('content'))) return 'docus';
  if (exists('book.toml')) return 'mdbook';
  if (exists('.gitbook.yaml') || exists('.gitbook.yml') || exists('SUMMARY.md')) return 'gitbook';
  if (exists('hugo.toml') || exists('hugo.yaml') || exists('hugo.json') || exists('config.toml')) return 'hugo';
  if (exists('_config.yml') || exists('_config.yaml')) return 'jekyll';
  if (exists('Home.md') && (exists('_Sidebar.md') || exists('_Footer.md'))) return 'github-wiki';
  if (exists('index.html')) {
    try {
      const html = nativeFs.readFileSync(path.join(cwd, 'index.html'), 'utf8');
      if (html.includes('$docsify') || html.includes('docsify')) return 'docsify';
    } catch { /* ignore */ }
  }
  if (exists('_order.yaml') || exists('docs/_order.yaml')) return 'readme';

  return null;
}

/**
 * Parse Markdown nested link lists (GitBook SUMMARY.md, mdBook SUMMARY.md, Docsify _sidebar.md)
 * into a docmd navigation array.
 */
export function parseMarkdownSummaryNav(raw: string): any[] {
  // Commented-out entries are not part of the navigation. Strip iteratively so nested/re-formed
  // comment markers cannot survive a single-pass regex replacement (CWE-116 / CodeQL alert #166).
  let stripped = raw;
  let prev: string;
  do {
    prev = stripped;
    stripped = stripped.replace(/<!--[\s\S]*?--!?>/g, '');
  } while (stripped !== prev);
  stripped = stripped.replace(/<!--[\s\S]*$/g, '');
  const lines = stripped.split(/\r?\n/);
  const root: any[] = [];
  // `node` is the entry that gets the items nested below; its `children` is added with the first one.
  const stack: { indent: number; node: any }[] = [{ indent: -1, node: { children: root } }];
  let currentGroup: any | null = null;

  for (const line of lines) {
    // Section headings (`## Getting Started`) in GitBook/mdBook SUMMARY.md
    const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (headingMatch) {
      const groupTitle = headingMatch[1].trim();
      if (groupTitle) {
        currentGroup = { title: groupTitle, children: [] };
        root.push(currentGroup);
        stack.length = 1;
        stack.push({ indent: -1, node: currentGroup });
      }
      continue;
    }

    const bulletMatch = line.match(/^(\s*)(?:[*+-]|\d+[.)])(?:\s|$)/);
    if (!bulletMatch) continue;

    const indent = bulletMatch[1].replace(/\t/g, '    ').length;
    const minDepth = currentGroup ? 2 : 1;
    while (stack.length > minDepth && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1].node;

    const itemMatch = line.match(/^\s*[*-]\s+\[([^\]]+)\]\(([^)]*)\)/);
    if (!itemMatch) {
      // An item that is not imported (e.g. `* Guide`): links nested below it take
      // its place, so they do not end up under the item above it.
      stack.push({ indent, node: parent });
      continue;
    }

    const title = itemMatch[1].trim();
    const target = itemMatch[2].trim();

    let item: any;
    if (/^(?:https?:|mailto:|tel:)/i.test(target)) {
      item = { title, path: target, external: true };
    } else if (target && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      item = { title, path: toNavPath(target) };
    } else {
      item = { title };
    }

    if (!parent.children) parent.children = [];
    parent.children.push(item);
    stack.push({ indent, node: item });
  }

  return root;
}

/**
 * Parse Mintlify `docs.json` (v1 tabs/groups, v2 pages/groups) or legacy `mint.json` navigation.
 */
export function parseMintlifyNav(navData: any): any[] {
  const convertEntry = (entry: any): any | null => {
    if (typeof entry === 'string') {
      const navPath = toNavPath(entry);
      return { title: entry === 'index' ? 'Introduction' : humanizeSlug(entry), path: navPath };
    }
    if (!entry || typeof entry !== 'object') return null;

    if (entry.group && Array.isArray(entry.pages)) {
      const children = entry.pages.map(convertEntry).filter(Boolean);
      return { title: String(entry.group), children };
    }
    if (entry.tab) {
      const children: any[] = [];
      if (Array.isArray(entry.groups)) children.push(...entry.groups.map(convertEntry).filter(Boolean));
      if (Array.isArray(entry.pages)) children.push(...entry.pages.map(convertEntry).filter(Boolean));
      if (children.length > 0) return { title: String(entry.tab), children };
    }
    if (entry.dropdown) {
      const children: any[] = [];
      if (Array.isArray(entry.groups)) children.push(...entry.groups.map(convertEntry).filter(Boolean));
      if (Array.isArray(entry.pages)) children.push(...entry.pages.map(convertEntry).filter(Boolean));
      if (children.length > 0) return { title: String(entry.dropdown), children };
    }
    return null;
  };

  if (Array.isArray(navData)) {
    return navData.map(convertEntry).filter(Boolean);
  }
  if (navData && typeof navData === 'object') {
    if (Array.isArray(navData.tabs)) return navData.tabs.map(convertEntry).filter(Boolean);
    if (Array.isArray(navData.groups)) return navData.groups.map(convertEntry).filter(Boolean);
    if (Array.isArray(navData.pages)) return navData.pages.map(convertEntry).filter(Boolean);
    if (Array.isArray(navData.dropdowns)) return navData.dropdowns.map(convertEntry).filter(Boolean);
  }
  return [];
}

/**
 * Parse Nextra `_meta.json` or Fumadocs `meta.json` recursively into a docmd navigation tree.
 */
export function parseMetaJsonNav(dir: string, urlPrefix = ''): any[] {
  const nextraMetaPath = path.join(dir, '_meta.json');
  const fumaMetaPath = path.join(dir, 'meta.json');
  const metaPath = nativeFs.existsSync(nextraMetaPath)
    ? nextraMetaPath
    : nativeFs.existsSync(fumaMetaPath)
      ? fumaMetaPath
      : null;

  if (!metaPath) return [];

  let parsed: any;
  try {
    parsed = JSON.parse(nativeFs.readFileSync(metaPath, 'utf8'));
  } catch {
    return [];
  }

  // Case 1: Fumadocs `{ title?, pages: ['index', '---Section---', 'guide', '...'] }`
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.pages)) {
    const items: any[] = [];
    for (const entry of parsed.pages) {
      if (typeof entry !== 'string') continue;
      const trimmed = entry.trim();
      if (!trimmed || trimmed === '...' || (trimmed.startsWith('---') && trimmed.endsWith('---'))) continue;
      const cleanName = trimmed.replace(/^!/, '');
      const subDir = path.join(dir, cleanName);
      const nextPrefix = urlPrefix ? `${urlPrefix}/${cleanName}` : cleanName;
      if (nativeFs.existsSync(subDir) && nativeFs.statSync(subDir).isDirectory()) {
        const subMetaPath = path.join(subDir, 'meta.json');
        let subTitle = humanizeSlug(cleanName);
        if (nativeFs.existsSync(subMetaPath)) {
          try {
            const sm = JSON.parse(nativeFs.readFileSync(subMetaPath, 'utf8'));
            if (sm.title) subTitle = String(sm.title);
          } catch { /* ignore */ }
        }
        const children = parseMetaJsonNav(subDir, nextPrefix);
        items.push(children.length > 0 ? { title: subTitle, children } : { title: subTitle, path: toNavPath(nextPrefix) });
      } else {
        items.push({
          title: cleanName === 'index' ? (parsed.title || 'Overview') : humanizeSlug(cleanName),
          path: toNavPath(cleanName === 'index' ? urlPrefix : nextPrefix)
        });
      }
    }
    return items;
  }

  // Case 2: Rspress array `_meta.json` (`['index', { type: 'dir', name: 'guide', label: 'Guide' }]`)
  if (Array.isArray(parsed)) {
    const items: any[] = [];
    for (const entry of parsed) {
      if (typeof entry === 'string') {
        const nextPrefix = urlPrefix ? `${urlPrefix}/${entry}` : entry;
        items.push({
          title: entry === 'index' ? 'Overview' : humanizeSlug(entry),
          path: toNavPath(entry === 'index' ? urlPrefix : nextPrefix)
        });
      } else if (entry && typeof entry === 'object' && entry.name) {
        const name = String(entry.name);
        const label = String(entry.label || humanizeSlug(name));
        const nextPrefix = urlPrefix ? `${urlPrefix}/${name}` : name;
        const subDir = path.join(dir, name);
        if (nativeFs.existsSync(subDir) && nativeFs.statSync(subDir).isDirectory()) {
          const children = parseMetaJsonNav(subDir, nextPrefix);
          items.push(children.length > 0 ? { title: label, children } : { title: label, path: toNavPath(nextPrefix) });
        } else {
          items.push({ title: label, path: toNavPath(nextPrefix) });
        }
      }
    }
    return items;
  }

  // Case 3: Nextra object `_meta.json` (`{ "index": "Introduction", "about": { "title": "About", "href": "..." } }`)
  if (parsed && typeof parsed === 'object') {
    const items: any[] = [];
    for (const [key, val] of Object.entries(parsed)) {
      if (key.startsWith('--') || key === '*') continue;
      const title = typeof val === 'string' ? val : (val && typeof val === 'object' && (val as any).title ? String((val as any).title) : humanizeSlug(key));
      const href = val && typeof val === 'object' && typeof (val as any).href === 'string' ? (val as any).href : null;
      if (href && /^https?:\/\//i.test(href)) {
        items.push({ title, path: href, external: true });
        continue;
      }
      const nextPrefix = urlPrefix ? `${urlPrefix}/${key}` : key;
      const subDir = path.join(dir, key);
      if (nativeFs.existsSync(subDir) && nativeFs.statSync(subDir).isDirectory()) {
        const children = parseMetaJsonNav(subDir, nextPrefix);
        if (children.length > 0) {
          const item: any = { title, children };
          if (nativeFs.existsSync(path.join(dir, `${key}.md`)) || nativeFs.existsSync(path.join(dir, `${key}.mdx`))) {
            item.path = toNavPath(nextPrefix);
          }
          items.push(item);
          continue;
        }
      }
      items.push({ title, path: toNavPath(key === 'index' ? urlPrefix : nextPrefix) });
    }
    return items;
  }

  return [];
}

/**
 * Map vendor admonition/callout types onto docmd's native callout variants.
 */
function mapCalloutType(rawType: string): 'info' | 'tip' | 'warning' | 'danger' {
  const t = rawType.toLowerCase().trim();
  if (t === 'tip' || t === 'check' || t === 'success' || t === 'hint') return 'tip';
  if (t === 'warning' || t === 'caution' || t === 'attention' || t === 'important') return 'warning';
  if (t === 'danger' || t === 'error' || t === 'bug' || t === 'failure') return 'danger';
  return 'info';
}

function escapeContainerTitle(title: string): string {
  return title.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// `=== "Title"`, `===! "Title"` (new group) and `===+ "Title"` (selected tab)
const MKDOCS_TAB = /^===([!+]*)\s+"(.*)"\s*$/;

/**
 * Read the lines indented by 4 spaces (or a tab) more than `indent`, without that indentation.
 * `next` is the first line after the body.
 */
function readIndentedBody(lines: string[], start: number, indent: string): { body: string[]; next: number } {
  const bodyIndent = new RegExp(`^${indent}(?: {4}|\\t)`);
  const body: string[] = [];
  let next = start;
  for (let j = start; j < lines.length; j++) {
    if (lines[j].trim() === '') continue;
    if (!bodyIndent.test(lines[j])) break;
    // Blank lines belong to the body only when more of it follows
    while (next < j) {
      body.push('');
      next++;
    }
    body.push(lines[j].replace(bodyIndent, ''));
    next = j + 1;
  }
  return { body, next };
}

/** Whether the nearest line above `index` with less than `indent` spaces starts a list item (or a `:   ` definition). */
function isInsideListItem(lines: string[], index: number, indent: number): boolean {
  for (let j = index - 1; j >= 0; j--) {
    if (lines[j].trim() === '') continue;
    const lineIndent = (lines[j].match(/^ */) as RegExpMatchArray)[0].length;
    if (lineIndent < indent) return /^ *(?:[-*+:]|\d+[.)])\s/.test(lines[j]);
  }
  return false;
}

/**
 * Transform platform-specific callouts/admonitions/MDX tags outside fenced code blocks
 * into native docmd containers or built-in `@docmd/plugin-mdx` components.
 * Returns `{ content, changed, usesMdx }`.
 */
export function transformMarkdownContent(
  raw: string,
  source: MigrateSourceId
): { content: string; changed: boolean; usesMdx: boolean } {
  const lines = raw.split('\n');
  const out: string[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let changed = false;
  let usesMdx = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const trimmed = line.trimStart();

    // Track fenced code blocks (``` or ~~~) so examples inside code blocks are NEVER rewritten
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && trimmed.slice(marker.length).trim() === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    // 1. Docusaurus / VitePress / VuePress / Starlight / Rspress / Vocs / Docus `:::type` containers
    if (source === 'docusaurus' || source === 'vitepress' || source === 'vuepress' || source === 'starlight' || source === 'rspress' || source === 'vocs' || source === 'docus') {
      // Matches `:::tip`, `::: tip`, `:::tip[Title]`, `:::tip{title="Title"}`, `:::tip Custom Title`, `::: details Title`
      const cMatch = line.match(/^:::\s*(note|info|tip|warning|caution|danger|important|details|alert)(?:\[([^\]]+)\]|{title="([^"]+)"}|\s+(.+))?\s*$/i);
      if (cMatch) {
        const rawType = cMatch[1].toLowerCase();
        const title = (cMatch[2] || cMatch[3] || cMatch[4] || '').trim();
        if (rawType === 'details') {
          line = title ? `::: collapsible "${escapeContainerTitle(title)}"` : '::: collapsible "Details"';
        } else {
          const mapped = mapCalloutType(rawType);
          line = title ? `::: callout ${mapped} "${escapeContainerTitle(title)}"` : `::: callout ${mapped}`;
        }
        changed = true;
      }
    }

    // 1b. Redocly `{% admonition type="info" name="Title" %}` / `{% /admonition %}` (Markdoc syntax)
    if (source === 'redocly') {
      const rdOpen = line.match(/^\s*\{%\s*admonition\b([^%]*?)%\}\s*$/);
      if (rdOpen) {
        const attrs = rdOpen[1];
        const t = (attrs.match(/type=["']([^"']+)["']/) || [])[1] || 'info';
        const name = (attrs.match(/name=["']([^"']+)["']/) || [])[1] || '';
        const mapped = mapCalloutType(t);
        line = name ? `::: callout ${mapped} "${escapeContainerTitle(name)}"` : `::: callout ${mapped}`;
        changed = true;
      } else if (/^\s*\{%\s*\/\s*admonition\s*%\}\s*$/.test(line)) {
        line = ':::';
        changed = true;
      }
    }

    // 1c. GitHub Wiki `[[Page Title]]` and `[[Label|Page-Target]]` wikilinks
    if (source === 'github-wiki' && line.includes('[[')) {
      const replaced = line.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, first, second) => {
        const label = first.trim();
        const target = (second || first).trim().toLowerCase().replace(/\s+/g, '-');
        return `[${label}](/${target === 'home' ? '' : `${target}/`})`;
      });
      if (replaced !== line) {
        line = replaced;
        changed = true;
      }
    }

    // 2. Starlight component imports & tags (`@astrojs/starlight/components`)
    if (source === 'starlight') {
      if (/^\s*import\s+[^;]*from\s+['"]@astrojs\/starlight\/components['"]\s*;?\s*$/.test(line)) {
        changed = true;
        continue;
      }
      if (line.includes('<CardGrid') || line.includes('</CardGrid>')) {
        line = line.replace(/<CardGrid(?:\s+[^>]*)?>/g, '<Cards cols={2}>').replace(/<\/CardGrid>/g, '</Cards>');
        changed = true;
        usesMdx = true;
      }
      if (line.includes('<Aside') || line.includes('</Aside>')) {
        line = line.replace(/<Aside\b([^>]*)>/g, (_m, attrs) => {
          const t = (attrs.match(/type=["']([^"']+)["']/) || [])[1] || 'info';
          const mapped = mapCalloutType(t);
          const cleanAttrs = attrs.replace(/type=["'][^"']+["']/, `type="${mapped}"`);
          return `<Callout${cleanAttrs}>`;
        }).replace(/<\/Aside>/g, '</Callout>');
        changed = true;
        usesMdx = true;
      }
    }

    // 3. Mintlify & Fern JSX components (`<Note>`, `<Tip>`, `<Warning>`, `<Info>`, `<Check>`, `<CardGroup>`, `<Columns>`)
    if (source === 'mintlify' || source === 'fern') {
      const mintCalloutOpen = line.match(/^(\s*)<(Note|Tip|Warning|Info|Check)(\s+[^>]*)?>/);
      if (mintCalloutOpen) {
        const mapped = mapCalloutType(mintCalloutOpen[2]);
        line = line.replace(/^(\s*)<(Note|Tip|Warning|Info|Check)(\s+[^>]*)?>/, `$1<Callout type="${mapped}"$3>`);
        changed = true;
        usesMdx = true;
      }
      if (/<\/(Note|Tip|Warning|Info|Check)>/.test(line)) {
        line = line.replace(/<\/(Note|Tip|Warning|Info|Check)>/g, '</Callout>');
        changed = true;
        usesMdx = true;
      }
      if (/<(CardGroup|Columns)\b/.test(line) || /<\/(CardGroup|Columns)>/.test(line)) {
        line = line
          .replace(/<(CardGroup|Columns)\b([^>]*)>/g, '<Cards$2>')
          .replace(/<\/(CardGroup|Columns)>/g, '</Cards>');
        changed = true;
        usesMdx = true;
      }
    }

    // 4. GitBook Liquid hints (`{% hint style="info" %}` ... `{% endhint %}`)
    if (source === 'gitbook') {
      const hintOpen = line.match(/^\s*\{%\s*hint\s+style=["']([^"']+)["']\s*%\}\s*$/);
      if (hintOpen) {
        line = `::: callout ${mapCalloutType(hintOpen[1])}`;
        changed = true;
      } else if (/^\s*\{%\s*endhint\s*%\}\s*$/.test(line)) {
        line = ':::';
        changed = true;
      }
    }

    // 5. Docsify blockquote callouts (`?> Tip text`, `!> Warning text`)
    if (source === 'docsify') {
      const docsifyTip = line.match(/^(\?|!)>\s+(.+)$/);
      if (docsifyTip) {
        const kind = docsifyTip[1] === '?' ? 'tip' : 'warning';
        out.push(`::: callout ${kind}`);
        out.push(docsifyTip[2]);
        out.push(':::');
        changed = true;
        continue;
      }
    }

    // 6. MkDocs Python-Markdown admonitions (`!!! note "Title"`) and content tabs (`=== "Title"`), both with a 4-space indented body
    if (source === 'mkdocs') {
      const indent = (line.match(/^ */) as RegExpMatchArray)[0];
      // An indented marker is a block when it is inside a list item. Anywhere else it is an indented code block.
      const isBlock = indent === '' || isInsideListItem(lines, i, indent.length);
      const marker = line.slice(indent.length);
      const convertBody = (bodyLines: string[]): string[] =>
        transformMarkdownContent(bodyLines.join('\n'), source).content.split('\n').map(l => (l ? indent + l : l));

      const admMatch = isBlock && marker.match(/^([!?]{3})\+?\s+(\w+)(?:\s+"([^"]*)")?\s*$/);
      if (admMatch) {
        const isCollapsible = admMatch[1] === '???';
        const mapped = mapCalloutType(admMatch[2]);
        const title = admMatch[3] || '';
        const { body, next } = readIndentedBody(lines, i + 1, indent);
        if (body.length > 0) {
          if (isCollapsible) {
            out.push(indent + (title ? `::: collapsible "${escapeContainerTitle(title)}"` : '::: collapsible "Details"'));
          } else {
            out.push(indent + (title ? `::: callout ${mapped} "${escapeContainerTitle(title)}"` : `::: callout ${mapped}`));
          }
          out.push(...convertBody(body), `${indent}:::`);
          i = next - 1;
          changed = true;
          continue;
        }
      }

      if (isBlock && MKDOCS_TAB.test(marker)) {
        const tabs: string[] = [];
        let next = i;
        for (;;) {
          // `===!` starts a new tab group, so it only joins as the first tab
          const tab = lines[next]?.startsWith(indent) && lines[next].slice(indent.length).match(MKDOCS_TAB);
          if (!tab || (tabs.length > 0 && tab[1].includes('!'))) break;
          const read = readIndentedBody(lines, next + 1, indent);
          tabs.push(`${indent}::: tab "${escapeContainerTitle(tab[2])}"`, ...convertBody(read.body), `${indent}::: /tab`);
          i = read.next - 1;
          next = read.next;
          while (next < lines.length && lines[next].trim() === '') next++;
        }
        out.push(`${indent}::: tabs`, ...tabs, `${indent}::: /tabs`);
        changed = true;
        continue;
      }
    }

    // 7. ReadMe.io emoji callouts (`> 📘 Title` / `> 🚧` / `> ❗️` / `> 👍`)
    if (source === 'readme') {
      const rmMatch = line.match(/^>\s*(📘|ℹ️|🚧|⚠️|❗️|❗|🚨|👍|✅)\s*(.*)$/);
      if (rmMatch) {
        const emoji = rmMatch[1];
        const kind = (emoji === '🚧' || emoji === '⚠️') ? 'warning'
          : (emoji === '❗️' || emoji === '❗' || emoji === '🚨') ? 'danger'
          : (emoji === '👍' || emoji === '✅') ? 'tip'
          : 'info';
        const title = rmMatch[2].trim();
        const bodyLines: string[] = [];
        let j = i + 1;
        while (j < lines.length && lines[j].startsWith('>')) {
          bodyLines.push(lines[j].replace(/^>\s?/, ''));
          j++;
        }
        out.push(title ? `::: callout ${kind} "${escapeContainerTitle(title)}"` : `::: callout ${kind}`);
        out.push(...bodyLines);
        out.push(':::');
        i = j - 1;
        changed = true;
        continue;
      }
    }

    // 8. Hugo shortcodes (`{{< callout type="warning" >}}` / `{{% alert color="warning" %}}`)
    if (source === 'hugo') {
      const hugoOpen = line.match(/^\s*\{\{[<%]\s*(callout|alert|hint|notice)\b([^}%>]*)[>%]\}\}\s*$/i);
      if (hugoOpen) {
        const attrStr = hugoOpen[2] || '';
        const typeAttr = (attrStr.match(/(?:type|color)=["']([^"']+)["']/) || attrStr.match(/^\s*["']?(\w+)["']?/) || [])[1] || 'info';
        const titleAttr = (attrStr.match(/title=["']([^"']+)["']/) || [])[1] || '';
        const mapped = mapCalloutType(typeAttr);
        line = titleAttr ? `::: callout ${mapped} "${escapeContainerTitle(titleAttr)}"` : `::: callout ${mapped}`;
        changed = true;
      } else if (/^\s*\{\{[<%]\s*\/\s*(callout|alert|hint|notice)\s*[>%]\}\}\s*$/i.test(line)) {
        line = ':::';
        changed = true;
      }
    }

    // Detect remaining JSX component usage so config enables `plugins.mdx` automatically
    if (!usesMdx && /<(Callout|Card|Cards|Steps|Step|Tabs|Tab|Badge|Tag)\b/.test(line)) {
      usesMdx = true;
    }

    out.push(line);
  }

  return { content: out.join('\n'), changed, usesMdx };
}

/**
 * Recursively walk `docsDir`, apply `transformMarkdownContent` (plus optional frontmatter hook),
 * and report counts of transformed files & whether MDX plugin should be enabled.
 */
export async function processMigratedDocs(
  docsDir: string,
  source: MigrateSourceId,
  frontmatterTransform?: (raw: string) => { content: string; changed: boolean }
): Promise<{ filesProcessed: number; syntaxConverted: number; usesMdx: boolean }> {
  let filesProcessed = 0;
  let syntaxConverted = 0;
  let usesMdx = false;

  if (!nativeFs.existsSync(docsDir)) {
    return { filesProcessed, syntaxConverted, usesMdx };
  }

  const walk = async (dir: string): Promise<void> => {
    const entries = await nativeFs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        await walk(full);
      } else if (entry.isFile() && /\.(md|mdx|markdown)$/i.test(entry.name)) {
        filesProcessed++;
        if (entry.name.toLowerCase().endsWith('.mdx')) usesMdx = true;
        let content = await nativeFs.promises.readFile(full, 'utf8');
        let dirty = false;

        if (frontmatterTransform) {
          const fmRes = frontmatterTransform(content);
          if (fmRes.changed) {
            content = fmRes.content;
            dirty = true;
          }
        }

        const synRes = transformMarkdownContent(content, source);
        if (synRes.changed) {
          content = synRes.content;
          dirty = true;
          syntaxConverted++;
        }
        if (synRes.usesMdx) usesMdx = true;

        if (dirty) {
          await nativeFs.promises.writeFile(full, content, 'utf8');
        }
      }
    }
  };

  await walk(docsDir);
  return { filesProcessed, syntaxConverted, usesMdx };
}
