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

export type ItemTagInput = string | number | { text?: string; label?: string; color?: string } | null | undefined;

const METHOD_MAP: Record<string, string> = {
  GET: 'is-method is-green',
  POST: 'is-method is-blue',
  PUT: 'is-method is-amber',
  PATCH: 'is-method is-amber',
  DELETE: 'is-method is-red',
  DEL: 'is-method is-red',
  WS: 'is-method is-purple',
  SSE: 'is-method is-purple',
  HEAD: 'is-method is-gray',
  OPTIONS: 'is-method is-gray',
};

const COLOR_ALIASES: Record<string, string> = {
  accent: 'accent',
  primary: 'accent',
  green: 'green',
  success: 'green',
  blue: 'blue',
  info: 'blue',
  amber: 'amber',
  warning: 'amber',
  red: 'red',
  danger: 'red',
  error: 'red',
  purple: 'purple',
  gray: 'gray',
  grey: 'gray',
};

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case '\'': return '&#39;';
      default: return ch;
    }
  });
}

/**
 * Render a unified tag/badge pill for navigation items, version switchers,
 * workspace project switchers, and i18n language switchers.
 */
export function renderTagBadge(raw: ItemTagInput, extraClass = ''): string {
  if (raw === null || raw === undefined || raw === '') return '';

  let text = '';
  let color = '';
  if (typeof raw === 'string' || typeof raw === 'number') {
    text = String(raw).trim();
  } else if (typeof raw === 'object') {
    const rawText = raw.text !== undefined ? raw.text : raw.label;
    if (rawText !== undefined && rawText !== null) {
      text = String(rawText).trim();
    }
    if (raw.color) {
      color = String(raw.color).trim().toLowerCase();
    }
  }
  if (!text) return '';

  const upper = text.toUpperCase();
  const mappedColor = color ? COLOR_ALIASES[color] : undefined;
  let cls = 'docmd-item-tag' + (extraClass ? ` ${extraClass}` : '');
  let styleAttr = '';

  if (!color && METHOD_MAP[upper]) {
    cls += ` ${METHOD_MAP[upper]}`;
  } else if (mappedColor) {
    cls += ` is-${mappedColor}${METHOD_MAP[upper] ? ' is-method' : ''}`;
  } else if (color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
    cls += ` is-custom${METHOD_MAP[upper] ? ' is-method' : ''}`;
    styleAttr = ` style="--badge-color: ${color}"`;
  } else if (upper === 'NEW' || upper === 'LATEST') {
    cls += ' is-accent';
  } else if (upper === 'STABLE' || upper === 'LTS') {
    cls += ' is-green';
  } else if (upper === 'BETA' || upper === 'ALPHA' || upper === 'PREVIEW' || upper === 'RC' || upper === 'CANARY' || upper === 'NEXT') {
    cls += ' is-purple';
  } else if (upper === 'DEPRECATED' || upper === 'LEGACY' || upper === 'WIP') {
    cls += ' is-amber';
  } else if (upper === 'EXPERIMENTAL' || upper === 'BREAKING') {
    cls += ' is-red';
  } else {
    cls += ' is-gray';
  }

  return `<span class="${cls}"${styleAttr}>${escapeHtml(text)}</span>`;
}
