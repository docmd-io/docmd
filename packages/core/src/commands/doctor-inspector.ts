/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import fs from 'node:fs';
import path from 'node:path';
import type { DiagnosticItem } from './doctor.js';

const SKIP_DIRS = new Set(['.git', '.docmd', 'node_modules', 'site', 'dist', '.next', '.astro']);

const SECRET_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: 'AWS Access Key', pattern: /\b(AKIA[0-9A-Z]{16})\b/ },
  { label: 'GitHub Token', pattern: /\b(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { label: 'Stripe Live Key', pattern: /\b(sk_live_[0-9a-zA-Z]{24,})\b/ },
  { label: 'Anthropic API Key', pattern: /\b(sk-ant-api03-[A-Za-z0-9_-]{20,})\b/ },
  { label: 'Slack Token', pattern: /\b(xox[baprs]-[0-9]{10,}-[0-9A-Za-z-]{10,})\b/ },
  { label: 'Private Key Material', pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
];

const PLACEHOLDER_RE = /(?:EXAMPLE|PLACEHOLDER|DUMMY|FAKE|TEST_KEY|YOUR_|00000000|12345678|xxxxxxxx)/i;

function stripTagsConvergent(input: string): string {
  let out = input;
  let prev = '';
  do {
    prev = out;
    out = out.replace(/<[^>]+>/g, '');
  } while (out !== prev);
  return out;
}

function trimTrailingSlashes(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 47) end--;
  return s.slice(0, end);
}

function slugifyHeading(text: string): string {
  let slug = stripTagsConvergent(
    text
      .toLowerCase()
      .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
  )
    .trim()
    .replace(/\s+/g, '-')
    // Match @docmd/parser: keep Unicode letters, digits, and combining marks after letters
    .replace(/(?<![\p{L}\p{M}\u200C\u200D])\p{M}+|[^\p{L}\p{M}\p{N}-]+/gu, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '');
  while (slug.endsWith('-')) slug = slug.slice(0, -1);
  return slug;
}

function stripFences(raw: string): string {
  const lines = raw.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!fence) {
      const m = trimmed.match(/^(`{3,}|~{3,})/);
      if (m) {
        fence = m[1][0];
        out.push('');
        continue;
      }
      out.push(line);
    } else {
      if (trimmed.startsWith(fence.repeat(3))) {
        fence = null;
      }
      out.push('');
    }
  }
  return out.join('\n');
}

function walkMarkdownFiles(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 8 || !fs.existsSync(dir)) return out;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkMarkdownFiles(full, out, depth + 1);
      } else if (entry.isFile() && /\.(md|markdown|mdx)$/i.test(entry.name)) {
        out.push(full);
      }
    }
  } catch { /* ignore unreadable dirs */ }
  return out;
}

function normalizeRouteKey(relPath: string): string {
  const posix = relPath.replace(/\\/g, '/').replace(/\.(md|markdown|mdx)$/i, '');
  if (posix === 'index') return '/';
  if (posix.endsWith('/index')) return '/' + posix.slice(0, -'/index'.length);
  return '/' + posix;
}

function resolveDocTarget(
  rawHref: string,
  fromFile: string,
  srcDir: string,
  cwd: string,
  isImage: boolean,
  staticDirs: string[]
): { exists: boolean; resolvedFile?: string } {
  const clean = rawHref.split('?')[0].split('#')[0].trim();
  if (!clean) return { exists: true, resolvedFile: fromFile };

  const fromDir = path.dirname(fromFile);
  const noLeading = clean.replace(/^\/+/, '');
  const noTrailing = trimTrailingSlashes(noLeading);

  if (isImage) {
    const candidates = [
      clean.startsWith('/') ? path.resolve(cwd, noLeading) : path.resolve(fromDir, clean),
      path.resolve(srcDir, noLeading),
      path.resolve(cwd, 'assets', noLeading.replace(/^assets\//, '')),
      ...staticDirs.map((s) => path.resolve(cwd, s, noLeading)),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return { exists: true, resolvedFile: c };
    }
    return { exists: false };
  }

  // Internal doc link resolution
  const baseDir = clean.startsWith('/') ? srcDir : fromDir;
  const rel = clean.startsWith('/') ? noTrailing : trimTrailingSlashes(clean);
  const docCandidates = [
    path.resolve(baseDir, rel),
    path.resolve(baseDir, `${rel}.md`),
    path.resolve(baseDir, `${rel}.markdown`),
    path.resolve(baseDir, `${rel}.mdx`),
    path.resolve(baseDir, rel, 'index.md'),
    path.resolve(baseDir, rel, 'index.markdown'),
    path.resolve(cwd, noTrailing),
    path.resolve(cwd, `${noTrailing}.md`),
    path.resolve(cwd, noTrailing, 'index.md'),
  ];
  for (const c of docCandidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return { exists: true, resolvedFile: c };
    }
  }
  // Allow links to static asset files (e.g. .pdf, .yaml, .json, .xml, .txt)
  if (/\.[a-z0-9]{2,5}$/i.test(noLeading) && !/\.(md|markdown|mdx|html?)$/i.test(noLeading)) {
    const assetCands = [
      path.resolve(cwd, noLeading),
      path.resolve(srcDir, noLeading),
      ...staticDirs.map((s) => path.resolve(cwd, s, noLeading)),
    ];
    if (assetCands.some((c) => fs.existsSync(c))) return { exists: true };
  }
  return { exists: false };
}

function collectNavTargets(nav: any, out: Set<string>) {
  if (!nav) return;
  const walk = (items: any[]) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item) continue;
      const target = item.path ?? item.file ?? item.url;
      if (typeof target === 'string' && !/^(?:https?:|\/\/|external:|#)/i.test(target)) {
        const clean = trimTrailingSlashes(target.split('?')[0].split('#')[0].replace(/^\/+/, '')).replace(/\.(md|markdown|mdx)$/i, '');
        out.add(clean === '' || clean === 'index' ? '/' : '/' + clean.replace(/\/index$/, ''));
      }
      if (item.items) walk(item.items);
      if (item.children) walk(item.children);
    }
  };
  if (Array.isArray(nav)) walk(nav);
  else if (typeof nav === 'object') {
    for (const val of Object.values(nav)) if (Array.isArray(val)) walk(val);
  }
}

export interface ContentInspectionSummary {
  diagnostics: DiagnosticItem[];
  concerns: number;
}

/**
 * Fast static content inspector shared by `docmd doctor` and the lightweight
 * post-build summary line. Checks broken relative links, missing heading anchors,
 * missing local images, duplicate routes, orphan pages, and accidental secret leaks.
 */
export function inspectDocsContent(
  srcDir: string,
  cwd: string,
  config: any = {},
  opts: { maxFiles?: number } = {}
): ContentInspectionSummary {
  const diagnostics: DiagnosticItem[] = [];
  if (!srcDir || !fs.existsSync(srcDir)) {
    return { diagnostics, concerns: 0 };
  }

  const files = walkMarkdownFiles(srcDir);
  if (files.length === 0) return { diagnostics, concerns: 0 };

  const maxFiles = opts.maxFiles ?? 600;
  const scanFiles = files.slice(0, maxFiles);
  const staticDirs: string[] = Array.isArray(config.static)
    ? config.static.filter((s: unknown) => typeof s === 'string')
    : (typeof config.static === 'string' ? [config.static] : []);

  // Pass 1: Index routes and headings + detect duplicate routes & secrets
  const routeMap = new Map<string, string[]>();
  const headingMap = new Map<string, Set<string>>();
  const rawContents = new Map<string, string>();
  const inboundRoutes = new Set<string>();

  for (const file of scanFiles) {
    const rel = path.relative(srcDir, file);
    const route = normalizeRouteKey(rel);
    const existing = routeMap.get(route) || [];
    existing.push(rel);
    routeMap.set(route, existing);

    let raw = '';
    try {
      raw = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    rawContents.set(file, raw);

    // Extract headings outside code fences
    const stripped = stripFences(raw);
    const headings = new Set<string>();
    const headingRe = /^#{1,6}\s+(.+?)\s*$/gm;
    let hm;
    while ((hm = headingRe.exec(stripped)) !== null) {
      const customId = hm[1].match(/\{#([a-zA-Z0-9_-]+)\}\s*$/);
      if (customId) headings.add(customId[1].toLowerCase());
      else headings.add(slugifyHeading(hm[1]));
    }
    headingMap.set(file, headings);

    // Secret leak scan (scans entire file including fences, skips obvious placeholder examples)
    const lines = raw.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line || PLACEHOLDER_RE.test(line)) continue;
      for (const rule of SECRET_RULES) {
        if (rule.pattern.test(line)) {
          diagnostics.push({
            name: 'Potential Secret',
            status: 'error',
            message: `${rule.label} detected in ${rel}:${li + 1}`,
            hint: 'Rotate the credential immediately and replace with an environment variable or placeholder.'
          });
          break;
        }
      }
    }
  }

  // Duplicate route diagnostics
  for (const [route, rels] of routeMap.entries()) {
    if (rels.length > 1) {
      diagnostics.push({
        name: 'Duplicate Route',
        status: 'warn',
        message: `Route "${route}" is generated by multiple files: ${rels.join(', ')}`,
        hint: 'Remove or rename one of the conflicting files.'
      });
    }
  }

  // Pass 2: Check relative links, heading anchors, and local images
  for (const file of scanFiles) {
    const raw = rawContents.get(file);
    if (!raw) continue;
    const rel = path.relative(srcDir, file);
    const stripped = stripFences(raw);

    // Markdown images & links: ![alt](target) and [text](target)
    const linkRe = /(!?)\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
    let lm;
    while ((lm = linkRe.exec(stripped)) !== null) {
      const isImage = lm[1] === '!';
      const target = lm[2].replace(/^<|>$/g, '').trim();
      if (!target || /^(?:https?:|mailto:|tel:|data:|javascript:|\/\/|external:)/i.test(target)) continue;

      // Skip workspace cross-project root links (/other-project/) unless clearly relative or missing .md
      if (!isImage && target.startsWith('/') && config._workspace) continue;

      if (target.startsWith('#')) {
        const anchor = target.slice(1).toLowerCase();
        const headings = headingMap.get(file);
        if (anchor && headings && headings.size > 0 && !headings.has(anchor)) {
          diagnostics.push({
            name: 'Broken Anchor',
            status: 'warn',
            message: `Missing heading anchor "${target}" in ${rel}`,
            hint: 'Verify the heading text or explicit {#id} in this file.'
          });
        }
        continue;
      }

      const [pathPart, hashPart] = target.split('#');
      const res = resolveDocTarget(pathPart, file, srcDir, cwd, isImage, staticDirs);
      if (!res.exists) {
        diagnostics.push({
          name: isImage ? 'Missing Asset' : 'Broken Link',
          status: 'warn',
          message: `${isImage ? 'Image' : 'Link'} "${target}" in ${rel} does not resolve to an existing file.`,
          hint: isImage ? 'Check the image path relative to the page or assets/.' : 'Fix the path or create the target document.'
        });
      } else if (!isImage && res.resolvedFile) {
        const targetRel = path.relative(srcDir, res.resolvedFile);
        if (!targetRel.startsWith('..')) {
          inboundRoutes.add(normalizeRouteKey(targetRel));
        }
        if (hashPart) {
          const targetHeadings = headingMap.get(res.resolvedFile);
          const anchor = hashPart.toLowerCase();
          if (targetHeadings && targetHeadings.size > 0 && !targetHeadings.has(anchor)) {
            diagnostics.push({
              name: 'Broken Anchor',
              status: 'warn',
              message: `Anchor "#${hashPart}" in "${target}" (from ${rel}) was not found in target file.`
            });
          }
        }
      }
    }
  }

  // Pass 3: Orphan page detection (only when explicit navigation is configured & no multi-version root ambiguity)
  if (config.navigation && !config.versions?.all?.length && !config.i18n?.locales?.length) {
    const navRoutes = new Set<string>();
    collectNavTargets(config.navigation, navRoutes);
    if (navRoutes.size > 0) {
      for (const [route, rels] of routeMap.entries()) {
        if (route === '/' || route === '/404' || route === '/skills') continue;
        const base = path.basename(rels[0]);
        if (base.startsWith('_')) continue;
        if (!navRoutes.has(route) && !inboundRoutes.has(route)) {
          diagnostics.push({
            name: 'Orphan Page',
            status: 'warn',
            message: `Page "${rels[0]}" is not listed in navigation or linked from any other page.`,
            hint: 'Add it to navigation in docmd.config or link to it from a guide.'
          });
        }
      }
    }
  }

  const concerns = diagnostics.filter((d) => d.status === 'warn' || d.status === 'error').length;
  return { diagnostics, concerns };
}
