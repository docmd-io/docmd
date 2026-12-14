/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/parser
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import { parseContainerHeader, stripContainerComment } from '../utils/container-helper.js';

export interface BlogArticleMeta {
  title: string;
  path: string;
  description?: string;
  excerpt?: string;
  date?: string;
  dateTs?: number;
  author?: string;
  authorRole?: string;
  authorAvatar?: string;
  tags?: string[];
  cover?: string;
  readingTime?: number;
  featured?: boolean;
  layout?: string;
}

export interface BlogsContainerOptions {
  view: 'grid' | 'list';
  limit: number;
  cols: 2 | 3;
  tags: string[];
  dir: string;
  filter: boolean;
  sort: 'newest' | 'oldest' | 'title';
  show: string[];
  hide: string[];
  empty: string;
  featuredOnly: boolean;
}

const DEFAULT_SHOW = ['image', 'date', 'author', 'tags', 'excerpt', 'readingTime'];

function escHtml(str: string): string {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[m] as string);
}

function isSafeMediaUrl(src: string): boolean {
  const s = (src || '').trim();
  if (!s) return false;
  if (/^https?:\/\//i.test(s)) return true;
  if (s.startsWith('/') || s.startsWith('./') || s.startsWith('../')) return true;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return true;
  return false;
}

function formatDisplayDate(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  } catch {
    return raw;
  }
}

export function parseBlogsOptions(headerRest: string): BlogsContainerOptions {
  const parsed = parseContainerHeader(headerRest, []);

  const rawView = String(parsed.view || parsed.layout || 'grid').toLowerCase();
  const view: 'grid' | 'list' = rawView === 'list' ? 'list' : 'grid';

  const rawLimit = parsed.limit ?? parsed.perPage ?? parsed.pageSize ?? '6';
  const parsedLimit = parseInt(String(rawLimit), 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 0 ? parsedLimit : 6;

  const rawCols = parseInt(String(parsed.cols || parsed.columns || '2'), 10);
  const cols: 2 | 3 = rawCols === 3 ? 3 : 2;

  const rawTags = String(parsed.tags || parsed.tag || '').trim();
  const tags = rawTags ? rawTags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean) : [];

  const dir = String(parsed.dir || parsed.source || parsed.path || '').trim();
  const filter = String(parsed.filter ?? 'true').toLowerCase() !== 'false' && String(parsed.noFilter || '').toLowerCase() !== 'true';

  const rawSort = String(parsed.sort || 'newest').toLowerCase();
  const sort: 'newest' | 'oldest' | 'title' =
    rawSort === 'oldest' ? 'oldest' : rawSort === 'title' ? 'title' : 'newest';

  const rawShow = String(parsed.show || '').trim();
  const show = rawShow
    ? rawShow.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_SHOW.map((s) => s.toLowerCase());

  const rawHide = String(parsed.hide || '').trim();
  const hide = rawHide ? rawHide.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [];

  const empty = String(parsed.empty || 'No articles match the selected filter.');
  const featuredOnly = String(parsed.featured || '').toLowerCase() === 'true';

  return { view, limit, cols, tags, dir, filter, sort, show, hide, empty, featuredOnly };
}

export function renderBlogsContainer(
  opts: BlogsContainerOptions,
  articles: BlogArticleMeta[],
  resolveHref: (p: string) => string = (p) => p,
  resolveAsset?: (p: string) => string
): string {
  const showSet = new Set(opts.show);
  for (const h of opts.hide) showSet.delete(h);

  const showImage = showSet.has('image') || showSet.has('cover');
  const showDate = showSet.has('date');
  const showAuthor = showSet.has('author');
  const showTags = showSet.has('tags') || showSet.has('tag');
  const showExcerpt = showSet.has('excerpt') || showSet.has('description');
  const showReadTime = showSet.has('readingtime') || showSet.has('readtime');

  // Filter articles
  let filtered = Array.isArray(articles) ? [...articles] : [];
  if (opts.dir) {
    const normDir = '/' + opts.dir.split('/').filter(Boolean).join('/');
    filtered = filtered.filter((a) => {
      const p = '/' + String(a.path || '').replace(/^\/+/, '');
      return p === normDir || p.startsWith(normDir + '/');
    });
  }
  if (opts.tags.length > 0) {
    filtered = filtered.filter((a) => {
      const aTags = (a.tags || []).map((t) => t.toLowerCase());
      return opts.tags.some((t) => aTags.includes(t));
    });
  }
  if (opts.featuredOnly) {
    filtered = filtered.filter((a) => a.featured === true);
  }

  // Sort deterministically
  filtered.sort((a, b) => {
    if (opts.sort === 'title') return (a.title || '').localeCompare(b.title || '');
    const ta = a.dateTs ?? (a.date ? Date.parse(a.date) || 0 : 0);
    const tb = b.dateTs ?? (b.date ? Date.parse(b.date) || 0 : 0);
    if (ta !== tb) return opts.sort === 'oldest' ? ta - tb : tb - ta;
    return (a.title || '').localeCompare(b.title || '');
  });

  if (filtered.length === 0) {
    return `<div class="docmd-container docmd-blogs is-empty"><p class="docmd-blogs-empty">${escHtml(opts.empty)}</p></div>\n`;
  }

  // Collect distinct tags across matching articles for interactive filter chips
  const tagCounts = new Map<string, number>();
  for (const a of filtered) {
    for (const t of a.tags || []) {
      const clean = t.trim();
      if (clean) tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
    }
  }

  let toolbarHtml = '';
  if (opts.filter && tagCounts.size > 1) {
    const chips = [
      `<button type="button" class="docmd-blogs-tag-btn is-active" data-blog-tag="all">All <span class="docmd-blogs-tag-count">${filtered.length}</span></button>`,
      ...Array.from(tagCounts.entries()).map(([tag, count]) =>
        `<button type="button" class="docmd-blogs-tag-btn" data-blog-tag="${escHtml(tag.toLowerCase())}">${escHtml(tag)} <span class="docmd-blogs-tag-count">${count}</span></button>`
      )
    ].join('');
    toolbarHtml = `<div class="docmd-blogs-toolbar" role="group" aria-label="Filter articles by tag">${chips}</div>`;
  }

  const arrowSvg = '<svg class="docmd-tile-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  const docIconSvg = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/></svg>';

  const itemsHtml = filtered.map((article, idx) => {
    const href = escHtml(resolveHref(article.path));
    const title = escHtml(article.title || 'Untitled');
    const excerpt = escHtml(article.excerpt || article.description || '');
    const dateStr = showDate ? formatDisplayDate(article.date) : '';
    const readStr = showReadTime && article.readingTime ? `${article.readingTime} min read` : '';
    const authorStr = showAuthor && article.author ? escHtml(article.author) : '';
    const tagList = (article.tags || []).map((t) => t.trim()).filter(Boolean);
    const dataTags = escHtml(tagList.map((t) => t.toLowerCase()).join(','));
    const hiddenAttr = opts.limit > 0 && idx >= opts.limit ? ' hidden' : '';

    const metaParts: string[] = [];
    if (dateStr) metaParts.push(`<time class="docmd-blog-date" datetime="${escHtml(article.date || '')}">${escHtml(dateStr)}</time>`);
    if (authorStr) metaParts.push(`<span class="docmd-blog-author">${authorStr}</span>`);
    if (readStr) metaParts.push(`<span class="docmd-blog-read">${escHtml(readStr)}</span>`);
    const metaHtml = metaParts.length > 0
      ? `<div class="docmd-blog-meta">${metaParts.join('<span class="docmd-blog-sep" aria-hidden="true">·</span>')}</div>`
      : '';

    const tagsHtml = showTags && tagList.length > 0
      ? `<div class="docmd-blog-tags">${tagList.slice(0, 3).map((t) => `<span class="docmd-blog-tag">${escHtml(t)}</span>`).join('')}</div>`
      : '';

    if (opts.view === 'list') {
      return `<a class="docmd-blog-row" href="${href}" data-blog-item data-blog-tags="${dataTags}"${hiddenAttr}>` +
        `<div class="docmd-blog-row-main">` +
          `<div class="docmd-blog-row-head"><span class="docmd-blog-title">${title}</span>${tagsHtml}</div>` +
          (showExcerpt && excerpt ? `<p class="docmd-blog-excerpt">${excerpt}</p>` : '') +
          `${metaHtml}` +
        `</div>` +
        `<span class="docmd-blog-row-arrow" aria-hidden="true">${arrowSvg}</span>` +
      `</a>`;
    }

    // Grid view uses our signature Preview Tile surface (edge-to-edge melted cover image or dotted-grid visual stage)
    let visualHtml = '';
    if (showImage) {
      if (article.cover && isSafeMediaUrl(article.cover)) {
        const imgSrc = resolveAsset ? resolveAsset(article.cover) : article.cover;
        visualHtml = `<div class="docmd-tile-media"><img src="${escHtml(imgSrc)}" alt="${title}" loading="lazy" decoding="async" /></div>`;
      } else {
        visualHtml = `<div class="docmd-tile-stage" aria-hidden="true"><span class="docmd-tile-icon">${docIconSvg}</span></div>`;
      }
    }

    const cardClasses = ['docmd-tile', 'docmd-blog-card', 'has-link'];
    if (showImage && article.cover && isSafeMediaUrl(article.cover)) cardClasses.push('has-media');
    else if (showImage) cardClasses.push('has-icon');

    return `<a class="${cardClasses.join(' ')}" href="${href}" data-blog-item data-blog-tags="${dataTags}"${hiddenAttr}>` +
      `${visualHtml}` +
      `<div class="docmd-tile-body">` +
        `${tagsHtml}` +
        `<div class="docmd-tile-title">${title}</div>` +
        (showExcerpt && excerpt ? `<p class="docmd-blog-excerpt">${excerpt}</p>` : '') +
        `<div class="docmd-blog-card-foot">${metaHtml}<span class="docmd-blog-read-link">Read ${arrowSvg}</span></div>` +
      `</div>` +
    `</a>`;
  }).join('');

  const listClass = opts.view === 'list' ? 'docmd-blogs-list' : `docmd-blogs-grid cols-${opts.cols}`;
  const totalPages = opts.limit > 0 ? Math.ceil(filtered.length / opts.limit) : 1;
  let paginationHtml = '';
  if (totalPages > 1) {
    const pageBtns = Array.from({ length: totalPages }, (_, i) =>
      `<button type="button" class="docmd-blogs-page-btn${i === 0 ? ' is-active' : ''}" data-blog-page="${i + 1}">${i + 1}</button>`
    ).join('');
    paginationHtml =
      `<nav class="docmd-blogs-pagination" aria-label="Articles pagination">` +
        `<button type="button" class="docmd-blogs-page-nav" data-blog-prev disabled>Previous</button>` +
        `<div class="docmd-blogs-page-nums">${pageBtns}</div>` +
        `<button type="button" class="docmd-blogs-page-nav" data-blog-next>Next</button>` +
      `</nav>`;
  }

  return `<div class="docmd-container docmd-blogs is-${opts.view}" data-blogs-view="${opts.view}" data-blogs-limit="${opts.limit}">` +
    `${toolbarHtml}` +
    `<div class="${listClass}">${itemsHtml}</div>` +
    `${paginationHtml}` +
  `</div>\n`;
}

const PLACEHOLDER_RE = /<div class="docmd-blogs-placeholder" data-blogs-config="([^"]+)"><\/div>/g;

/**
 * Hydrate build-time `::: blogs` placeholders once all site pages have been parsed.
 */
export function hydrateBlogsPlaceholders(
  html: string,
  articles: BlogArticleMeta[],
  resolveHref: (p: string) => string,
  resolveAsset?: (p: string) => string
): string {
  if (!html || !html.includes('docmd-blogs-placeholder')) return html;
  return html.replace(PLACEHOLDER_RE, (_full, encoded) => {
    try {
      const jsonStr = encoded
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
      const opts = JSON.parse(jsonStr) as BlogsContainerOptions;
      return renderBlogsContainer(opts, articles, resolveHref, resolveAsset);
    } catch {
      return '';
    }
  });
}

function blogsRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();
  const cleanContent = stripContainerComment(lineContent);

  const openMatch = cleanContent.match(/^:::\s*(?:blogs?|articles?)(?:\s+(.*))?$/i);
  if (!openMatch) return false;
  if (silent) return true;

  let headerRest = (openMatch[1] || '').trim();
  const isInlineSelfClose = /(?:\s|^)(?:\/:::|:::|\/(?:blogs?|articles?))\s*$/i.test(headerRest);
  if (isInlineSelfClose) {
    headerRest = headerRest.replace(/(?:\s|^)(?:\/:::|:::|\/(?:blogs?|articles?))\s*$/i, '').trim();
  }

  let nextLine = startLine;
  if (!isInlineSelfClose) {
    // Check if there is an explicit closing ::: within the next few lines
    let scan = startLine + 1;
    let foundClose = false;
    while (scan < endLine) {
      const sStart = state.bMarks[scan] + state.tShift[scan];
      const sMax = state.eMarks[scan];
      const sContent = state.src.slice(sStart, sMax).trim();
      if (/^:::\s*(?:\/(?:blogs?|articles?)|end(?:blogs?|articles?)|\/)?$/i.test(sContent)) {
        foundClose = true;
        nextLine = scan;
        break;
      }
      if (sContent !== '') {
        // Non-empty line inside block: allow key:value option lines too
        if (/^[a-zA-Z][\w-]*\s*[:=]/.test(sContent)) {
          headerRest = (headerRest + ' ' + sContent).trim();
          scan++;
          continue;
        }
        break;
      }
      scan++;
    }
    if (!foundClose) {
      // Allow single-line self-closing `::: blogs view:grid limit:6` without trailing /:::
      nextLine = startLine;
    }
  }

  const opts = parseBlogsOptions(headerRest);
  const token = state.push('html_block', '', 0);

  if (Array.isArray(state.env?.articles)) {
    token.content = renderBlogsContainer(opts, state.env.articles);
  } else {
    const encoded = escHtml(JSON.stringify(opts));
    token.content = `<div class="docmd-blogs-placeholder" data-blogs-config="${encoded}"></div>\n`;
  }

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'blogs',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_blogs', blogsRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });
  }
};
