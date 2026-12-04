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

import fs from 'fs';
import path from 'path';
import { normalizeInternalHref } from '@docmd/parser';

/**
 * Convert a file/folder name to a URL-safe slug.
 * Replaces spaces and URL-unsafe characters with hyphens so that the
 * generated nav link, the output file path, and the browser URL all agree.
 *
 * Examples:
 *   "folder with space"  → "folder-with-space"
 *   "my file (draft)"   → "my-file-draft"
 *   "already-slug_ok"   → "already-slug_ok"  (no change)
 */
function slugifySegment(name: string): string {
  return name
    .replace(/\s+/g, '-')               // spaces → hyphens
    .replace(/[^a-zA-Z0-9\-_.~]/g, '-') // unsafe URL chars → hyphens
    .replace(/-{2,}/g, '-')             // collapse consecutive hyphens
    .replace(/^-+|-+$/g, '')            // strip leading/trailing hyphens
    || name;                             // fallback: keep original if result is empty
}

/**
 * Parse a leading numeric ordering prefix from a filename or folder name.
 * Matches 1–3 digit (or dotted like `1.2`) ordering prefixes followed by a
 * separator and a non-empty remainder, while intentionally preserving 4-digit
 * years (`2025-release-notes.md`) and standalone numbers (`404.md`).
 */
export function parseNumericPrefix(rawName: string): { order: number | null; displayBase: string } {
  const match = rawName.match(/^(\d{1,3}(?:\.\d{1,3})?)(?:\s*[-_.]+\s*|\s+)(.+)$/);
  if (!match) {
    return { order: null, displayBase: rawName };
  }
  const parsed = Number(match[1]);
  const remainder = match[2].trim();
  if (!Number.isFinite(parsed) || !remainder) {
    return { order: null, displayBase: rawName };
  }
  return { order: parsed, displayBase: remainder };
}

function prettifyDisplayName(rawName: string): string {
  const { displayBase } = parseNumericPrefix(rawName);
  return displayBase
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

function stripQuotes(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

interface ExtractedMeta {
  title: string;
  order: number | null;
  hidden: boolean;
}

// Extract nav metadata (nav_title, title, order/sidebar_position, hidden/draft)
// from YAML Frontmatter or H1 without loading heavy parsers.
function extractMetaFromFile(filePath: string, filename: string): ExtractedMeta {
  const cleanName = filename.replace(/\.(md|ejs)$/i, '');
  const { order: prefixOrder } = parseNumericPrefix(cleanName);
  let fmOrder: number | null = null;
  let hidden = false;
  let title: string | null = null;

  try {
    const content = fs.readFileSync(filePath, 'utf8');

    // 1. Try YAML frontmatter (CRLF-safe)
    const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (fmMatch) {
      const fm = fmMatch[1];

      const hiddenMatch = fm.match(/^(?:hidden|draft):\s*(true|false)\s*$/mi);
      if (hiddenMatch && hiddenMatch[1].toLowerCase() === 'true') {
        hidden = true;
      }

      const orderMatch = fm.match(/^(?:order|sidebar_position|sidebarPosition):\s*(-?\d+(?:\.\d+)?)\s*$/mi);
      if (orderMatch) {
        const parsed = Number(orderMatch[1]);
        if (Number.isFinite(parsed)) fmOrder = parsed;
      }

      const navTitleMatch = fm.match(/^(?:nav_title|navTitle):\s*(.+)$/m);
      if (navTitleMatch) {
        title = stripQuotes(navTitleMatch[1]);
      }

      if (!title) {
        const titleMatch = fm.match(/^title:\s*(.+)$/m);
        if (titleMatch) title = stripQuotes(titleMatch[1]);
      }
    }

    // 2. Try H1 heading if frontmatter didn't set a title
    if (!title) {
      const body = fmMatch ? content.slice(fmMatch[0].length) : content;
      const h1Match = body.match(/^#\s+(.+)$/m);
      if (h1Match) title = h1Match[1].trim();
    }
  } catch { /* ignore parser errors */ }

  // 3. Fallback: Prettify filename (strip numeric ordering prefix from display title only)
  if (!title) {
    title = prettifyDisplayName(cleanName);
  }

  return {
    title,
    order: fmOrder !== null ? fmOrder : prefixOrder,
    hidden,
  };
}

function buildAutoNavInternal(dir: string, basePath = '/'): any[] { // Default base path is root '/'
  const items = fs.readdirSync(dir, { withFileTypes: true });
  const nav: any[] = [];

  // Handle index.md/index.ejs (or README.md if no index.md) -> maps to the folder root
  const hasIndex = items.some(i => /^index\.(md|ejs)$/i.test(i.name));

  for (const item of items) {
    // Skip hidden files, node_modules, and typical output/asset dirs
    if (
      item.name.startsWith('.') ||
      item.name === '_playground' ||
      item.name === 'node_modules' ||
      item.name === 'assets' ||
      item.name === 'site' ||
      item.name === 'dist' ||
      item.name === 'bin' ||
      item.name === 'src' ||
      item.name === 'lib' ||
      item.name === 'test' ||
      item.name === 'tests' ||
      item.name === 'coverage' ||
      item.name === 'scripts' ||
      item.name === 'temp' ||
      item.name === 'tmp' ||
      item.name === 'build' ||
      item.name === 'vendor'
    ) continue;

    const fullPath = path.join(dir, item.name);

    // Construct URL path: basePath + slugified filename.
    // Keep any numeric filename prefix intact in the URL slug so relative links never break.
    const safeBase = basePath.endsWith('/') ? basePath : basePath + '/';
    const relPath = safeBase + slugifySegment(item.name);

    if (item.isDirectory()) {
      const children = buildAutoNavInternal(fullPath, relPath);
      if (children.length > 0) {
        const relPathWithSlash = relPath.endsWith('/') ? relPath : relPath + '/';
        const indexChildIndex = children.findIndex(c => c.path === relPath || c.path === relPathWithSlash);

        let folderPath: string | undefined = undefined;
        let folderIndexOrder: number | null = null;
        if (indexChildIndex >= 0) {
          folderPath = children[indexChildIndex].path;
          if (typeof children[indexChildIndex]._order === 'number') {
            folderIndexOrder = children[indexChildIndex]._order;
          }
          children.splice(indexChildIndex, 1);
        }

        const { order: dirPrefixOrder } = parseNumericPrefix(item.name);
        const folderOrder = folderIndexOrder !== null ? folderIndexOrder : dirPrefixOrder;
        const title = prettifyDisplayName(item.name);

        if (children.length === 0 && folderPath) {
          nav.push({
            title,
            path: folderPath,
            _order: folderOrder,
          });
        } else {
          const navItem: any = {
            title,
            collapsible: true,
            children,
            _order: folderOrder,
          };
          if (folderPath) {
            navItem.path = folderPath;
          }
          nav.push(navItem);
        }
      }
    } else if (item.isFile() && /\.(md|ejs)$/i.test(item.name)) {
      const meta = extractMetaFromFile(fullPath, item.name);
      if (meta.hidden) continue;

      let linkPath = relPath;

      const isIndex = /^index\.(md|ejs)$/i.test(item.name);
      const isReadme = item.name.toLowerCase() === 'readme.md';

      if (isIndex || (isReadme && !hasIndex)) {
        linkPath = basePath === '/' ? '/' : normalizeInternalHref(basePath);
      } else {
        // Use centralised normaliser for clean URLs with trailing slash
        linkPath = normalizeInternalHref(linkPath);
      }

      nav.push({ title: meta.title, path: linkPath, _order: meta.order });
    }
  }

  // Sort:
  // 1. Current folder root (index.md / README.md) first
  // 2. Items with explicit numeric order (frontmatter order/sidebar_position or filename prefix) ascending
  // 3. Unordered items: files before folders, then natural alphabetical order
  nav.sort((a, b) => {
    const aIsRoot = a.path === basePath || a.path === basePath + '/' || a.path === '' || a.path === '/';
    const bIsRoot = b.path === basePath || b.path === basePath + '/' || b.path === '' || b.path === '/';

    if (aIsRoot && !bIsRoot) return -1;
    if (!aIsRoot && bIsRoot) return 1;

    const aHasOrder = typeof a._order === 'number';
    const bHasOrder = typeof b._order === 'number';
    if (aHasOrder && bHasOrder && a._order !== b._order) {
      return a._order - b._order;
    }
    if (aHasOrder && !bHasOrder) return -1;
    if (!aHasOrder && bHasOrder) return 1;

    const aIsDir = !!a.children;
    const bIsDir = !!b.children;

    if (aIsDir && !bIsDir) return 1;
    if (!aIsDir && bIsDir) return -1;

    return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
  });

  return nav;
}

function stripOrderMeta(items: any[]): any[] {
  for (const item of items) {
    delete item._order;
    if (Array.isArray(item.children)) {
      stripOrderMeta(item.children);
    }
  }
  return items;
}

/**
 * Recursively builds the navigation array for Zero Config mode.
 */
export function buildAutoNav(dir: string, basePath = '/'): any[] {
  return stripOrderMeta(buildAutoNavInternal(dir, basePath));
}