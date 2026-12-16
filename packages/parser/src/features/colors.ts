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

const SAFE_CSS_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([a-zA-Z0-9#%,.\s\/-]+\))$/;

function parseHexToRgb(color: string): [number, number, number] | null {
  const c = color.trim();
  if (!c.startsWith('#')) return null;
  const hex = c.slice(1);
  if (hex.length === 3 || hex.length === 4) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
    ];
  }
  if (hex.length === 6 || hex.length === 8) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  return null;
}

function getContrastTone(color: string): 'light' | 'dark' {
  const rgb = parseHexToRgb(color);
  if (!rgb) return 'dark';
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? 'dark' : 'light';
}

interface ColorEntry {
  color: string;
  label: string;
  note: string;
  rgbLabel: string;
  tone: 'light' | 'dark';
}

const CSS_COLOR_TOKEN_RE = /^(?:#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]+\))$/;

function parseColorLine(line: string): ColorEntry | null {
  let trimmed = line.trim().replace(/^[-*]\s+/, '');
  if (!trimmed) return null;

  // Allow nested inline `::: color ...` declarations inside `::: colors ... :::`
  // with or without trailing `:::`, `/:::`, or `::: /color`.
  const nestedInline = trimmed.match(/^:::\s*(?:color|swatch)\s+(.*)$/i);
  if (nestedInline) {
    trimmed = nestedInline[1].replace(/(?:\s|^)(?:\/:::|:::\s*\/(?:color|swatch)|:::|\/(?:color|swatch))\s*$/i, '').trim();
    if (!trimmed) return null;
  }

  // Tokenise preserving quoted strings and functional CSS colors like `rgb(79, 70, 229)`.
  const rawTokens: Array<{ value: string; quoted: boolean }> = [];
  const tokenRe = /"([^"]*)"|'([^']*)'|((?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]+\))|(\S+)/g;
  let m;
  while ((m = tokenRe.exec(trimmed)) !== null) {
    if (m[1] !== undefined) rawTokens.push({ value: m[1], quoted: true });
    else if (m[2] !== undefined) rawTokens.push({ value: m[2], quoted: true });
    else if (m[3] !== undefined) rawTokens.push({ value: m[3], quoted: false });
    else if (m[4] !== undefined) rawTokens.push({ value: m[4], quoted: false });
  }
  if (rawTokens.length === 0) return null;

  // Locate the CSS color token in any position so both `#hex "Label"` and `"Label" #hex` work.
  const colorIdx = rawTokens.findIndex(
    (tok) => !tok.quoted && CSS_COLOR_TOKEN_RE.test(tok.value) && SAFE_CSS_COLOR_RE.test(tok.value)
  );
  if (colorIdx === -1) return null;

  const color = rawTokens[colorIdx].value.trim();
  const remaining = rawTokens.filter((_, idx) => idx !== colorIdx);

  let label = '';
  let note = '';
  if (remaining.length > 0) {
    const hasQuoted = remaining.some((t) => t.quoted);
    if (hasQuoted) {
      label = remaining[0].value;
      note = remaining.slice(1).map((t) => t.value).join(' ');
    } else if (colorIdx === 0) {
      label = remaining.map((t) => t.value).join(' ');
    } else {
      // Unquoted tokens before color form the label; tokens after color form the note.
      const before = rawTokens.slice(0, colorIdx).map((t) => t.value).join(' ');
      const after = rawTokens.slice(colorIdx + 1).map((t) => t.value).join(' ');
      label = before || after;
      note = before ? after : '';
    }
  }

  const rgb = parseHexToRgb(color);
  const rgbLabel = rgb ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` : '';

  return {
    color,
    label: label || color.toUpperCase(),
    note,
    rgbLabel,
    tone: getContrastTone(color),
  };
}

function renderColors(entries: ColorEntry[], isCompact: boolean, escapeHtml: (s: string) => string): string {
  const cards = entries.map((entry) => {
    const safeColor = escapeHtml(entry.color);
    const safeLabel = escapeHtml(entry.label);
    const safeNote = entry.note ? `<span class="docmd-color-note">${escapeHtml(entry.note)}</span>` : '';
    const safeRgb = entry.rgbLabel ? `<span class="docmd-color-rgb">${escapeHtml(entry.rgbLabel)}</span>` : '';
    const toneClass = entry.tone === 'light' ? 'tone-light' : 'tone-dark';

    return `<button type="button" class="docmd-color-card" data-copy-color="${safeColor}" aria-label="Copy ${safeLabel} (${safeColor})">` +
      `<span class="docmd-color-chip ${toneClass}" style="background-color: ${safeColor};">` +
        `<span class="docmd-color-copy-hint">Copy</span>` +
      `</span>` +
      `<span class="docmd-color-info">` +
        `<span class="docmd-color-name">${safeLabel}</span>` +
        `<span class="docmd-color-values"><code class="docmd-color-hex">${safeColor}</code>${safeRgb}</span>` +
        `${safeNote}` +
      `</span>` +
    `</button>`;
  }).join('');

  const compactClass = isCompact ? ' is-compact' : '';
  return `<div class="docmd-container docmd-colors${compactClass}">${cards}</div>\n`;
}

function colorsRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();

  const openMatch = lineContent.match(/^:::\s*(colors?|swatch(?:es)?)(?:\s+(.*))?$/i);
  if (!openMatch) return false;

  const containerWord = openMatch[1].toLowerCase();
  const isSingular = containerWord === 'color' || containerWord === 'swatch';

  let headerRest = (openMatch[2] || '').trim();
  const isInlineSelfClose = /(?:\s|^)(?:\/:::|:::\s*\/(?:colors?|swatch(?:es)?)|:::|\/(?:colors?|swatch(?:es)?))\s*$/i.test(headerRest);
  if (isInlineSelfClose) {
    headerRest = headerRest.replace(/(?:\s|^)(?:\/:::|:::\s*\/(?:colors?|swatch(?:es)?)|:::|\/(?:colors?|swatch(?:es)?))\s*$/i, '').trim();
  }

  let isCompact = false;
  if (/^compact(?:\s|$)/i.test(headerRest)) {
    isCompact = true;
    headerRest = headerRest.replace(/^compact\s*/i, '').trim();
  }

  let nextLine = startLine;
  const entries: ColorEntry[] = [];

  let hasHeaderEntry = false;
  if (headerRest) {
    const inlineEntry = parseColorLine(headerRest);
    if (inlineEntry) {
      entries.push(inlineEntry);
      hasHeaderEntry = true;
    }
  }

  // Standalone single-line `::: color #hex "Label"` (or `"Label" #hex`) without trailing `:::`
  // should render immediately unless a matching closing `:::` immediately follows.
  if (!isInlineSelfClose && isSingular && hasHeaderEntry) {
    const peek = startLine + 1;
    if (peek < endLine) {
      const peekStart = state.bMarks[peek] + state.tShift[peek];
      const peekMax = state.eMarks[peek];
      const peekContent = state.src.slice(peekStart, peekMax).trim();
      if (/^:::\s*(?:\/(?:colors?|swatch(?:es)?)|end(?:colors?|swatch(?:es)?)|\/)?$/i.test(peekContent)) {
        nextLine = peek;
      }
    }
  } else if (!isInlineSelfClose) {
    let found = false;
    while (nextLine < endLine) {
      nextLine++;
      if (nextLine >= endLine) break;
      const nextStart = state.bMarks[nextLine] + state.tShift[nextLine];
      const nextMax = state.eMarks[nextLine];
      const nextContent = state.src.slice(nextStart, nextMax).trim();
      if (/^:::\s*(?:\/(?:colors?|swatch(?:es)?)|end(?:colors?|swatch(?:es)?)|\/)?$/i.test(nextContent)) {
        found = true;
        break;
      }
    }
    if (!found) return false;

    for (let i = startLine + 1; i < nextLine; i++) {
      const line = state.src.slice(state.bMarks[i], state.eMarks[i]);
      const parsed = parseColorLine(line);
      if (parsed) entries.push(parsed);
    }
  }

  if (entries.length === 0) return false;
  if (silent) return true;

  const token = state.push('html_block', '', 0);
  token.content = renderColors(entries, isCompact, state.md.utils.escapeHtml);

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'colors',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_colors', colorsRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });
  }
};
