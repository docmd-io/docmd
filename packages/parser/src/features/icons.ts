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

import { renderIcon } from '../utils/icon-renderer.js';
import { processHref } from '../utils/normalize-href.js';
import { ensureLineBreakIfNeeded, parseContainerHeader } from '../utils/container-helper.js';

function unquote(value: string): string {
  if (!value) return '';
  if (value.length >= 2) {
    const first = value.charAt(0);
    const last = value.charAt(value.length - 1);
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

const SAFE_CSS_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{2,30}|(?:rgb|rgba|hsl|hsla|oklch|oklab|color-mix|var)\([a-zA-Z0-9#%,.\s\/-]+\))$/;
const SAFE_CSS_SIZE_RE = /^\d+(?:\.\d+)?(?:px|em|rem|ch|%)$/;

function resolveIconColor(val: string): string {
  const v = unquote(val).trim();
  switch (v.toLowerCase()) {
    case 'success': return '#10b981';
    case 'warning': return '#f59e0b';
    case 'danger':
    case 'error': return '#ef4444';
    case 'info': return '#3b82f6';
    case 'primary': return 'var(--accent-color, #0369a1)';
    case 'muted': return 'var(--text-muted, #64748b)';
    default: return v;
  }
}

function resolveIconSize(val: string): string {
  const v = unquote(val).trim();
  if (!v) return '1em';
  switch (v.toLowerCase()) {
    case 'xs': return '0.75em';
    case 'sm': return '0.875em';
    case 'md': return '1em';
    case 'lg': return '1.25em';
    case 'xl': return '1.5em';
    default:
      return SAFE_CSS_SIZE_RE.test(v) ? v : '1em';
  }
}

function parseIconArgs(rawInput: string): {
  name: string;
  color: string;
  size: string;
  link: string;
  title: string;
  strokeWidth: string;
} {
  const parsed = parseContainerHeader(rawInput, ['name']);
  const name = unquote(
    parsed.name ||
    parsed.icon ||
    (parsed.iconify ? `iconify:${parsed.iconify}` : '')
  ).trim();
  const color = parsed.color || parsed.style || '';
  const size = parsed.size || '';
  const link = unquote(parsed.url || parsed.link || parsed.href || '').trim();
  const title = unquote(parsed.title || parsed.label || parsed.alt || '').trim();
  const rawStroke = unquote(parsed.stroke || parsed.strokewidth || '').trim();
  const strokeWidth = /^\d+(?:\.\d+)?$/.test(rawStroke) ? rawStroke : '';

  return { name, color, size, link, title, strokeWidth };
}

function renderInlineIconHtml(
  name: string,
  color: string,
  size: string,
  link: string,
  title: string,
  strokeWidth: string,
  state: any
): string {
  if (!name) return '';

  const resolvedSize = resolveIconSize(size);
  const iconOpts: Record<string, any> = {
    class: 'docmd-inline-icon-svg',
    width: resolvedSize,
    height: resolvedSize
  };
  if (strokeWidth) {
    iconOpts.strokeWidth = strokeWidth;
  }

  const svgHtml = renderIcon(name, iconOpts);
  if (!svgHtml) return '';

  const styleParts: string[] = [];
  if (size) {
    const safeSize = state.md.utils.escapeHtml(resolvedSize);
    styleParts.push(`font-size: ${safeSize}`);
  }
  if (color) {
    const resolvedColor = resolveIconColor(color);
    if (SAFE_CSS_COLOR_RE.test(resolvedColor)) {
      const safeColor = state.md.utils.escapeHtml(resolvedColor);
      styleParts.push(`color: ${safeColor}`);
    }
  }

  const styleAttr = styleParts.length > 0 ? ` style="${styleParts.join('; ')};"` : '';
  const a11yAttrs = title
    ? ` role="img" aria-label="${state.md.utils.escapeHtml(title)}" title="${state.md.utils.escapeHtml(title)}"`
    : ' aria-hidden="true"';

  let html = `<span class="docmd-inline-icon"${styleAttr}${a11yAttrs}>${svgHtml}</span>`;

  if (link) {
    const { href, isExternal } = processHref(link, state);
    const safeHref = state.md.utils.escapeHtml(href);
    const targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    const linkTitle = title ? ` title="${state.md.utils.escapeHtml(title)}" aria-label="${state.md.utils.escapeHtml(title)}"` : '';
    html = `<a href="${safeHref}" class="docmd-inline-icon-link"${linkTitle}${targetAttr}>${html}</a>`;
  }

  return html;
}

function iconBlockRule(state: any, startLine: number, _endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();

  const match = lineContent.match(/^:::\s*icon\s+(.*)$/i);
  if (!match) return false;
  // If there is trailing prose after the closing tag, let paragraph + inline rule handle it
  if (/^:::\s*icon\s+.*?(?:\/:::|:::\s*(?:\/icon|\/)?)\s*\S/i.test(lineContent)) return false;
  if (silent) return true;

  let rest = match[1].trim();
  rest = rest.replace(/\s*(?:\/:::|:::\s*(?:\/icon|\/)?)\s*$/i, '').trim();

  const { name, color, size, link, title, strokeWidth } = parseIconArgs(rest);
  if (!name) return false;

  ensureLineBreakIfNeeded(state, startLine);

  const token = state.push('html_inline', '', 0);
  token.content = renderInlineIconHtml(name, color, size, link, title, strokeWidth, state);

  if (!state.env) state.env = {};
  state.env.__lastContainerEndLine = startLine + 1;

  state.line = startLine + 1;
  return true;
}

function iconInlineRule(state: any, silent: boolean) {
  const start = state.pos;
  const max = state.posMax;

  if (state.src.charCodeAt(start) !== 0x3A /* : */) return false;
  if (state.src.slice(start, start + 3) !== ':::') return false;

  const slice = state.src.slice(start, max);
  // Inline form requires explicit closer (`:::`, `/:::`, or `::: /icon`) OR end-of-line
  const match = slice.match(
    /^:::\s*icon\s+((?:(?!:::).)+?)(?:\s*(?:\/:::|:::(?:\s*\/icon|\s*\/)?)|$)/i
  );
  if (!match) return false;
  if (silent) return true;

  const { name, color, size, link, title, strokeWidth } = parseIconArgs(match[1].trim());
  if (!name) return false;

  state.pos += match[0].length;

  const token = state.push('html_inline', '', 0);
  token.content = renderInlineIconHtml(name, color, size, link, title, strokeWidth, state);

  return true;
}

export default {
  name: 'icons',
  setup(md: any) {
    md.block.ruler.before('paragraph', 'docmd_icon', iconBlockRule, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
    md.inline.ruler.before('text', 'docmd_icon_inline', iconInlineRule);
  }
};
