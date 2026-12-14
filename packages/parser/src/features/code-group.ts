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

const LANG_LABELS: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  py: 'Python',
  python: 'Python',
  rb: 'Ruby',
  ruby: 'Ruby',
  rs: 'Rust',
  rust: 'Rust',
  go: 'Go',
  golang: 'Go',
  java: 'Java',
  kt: 'Kotlin',
  kotlin: 'Kotlin',
  swift: 'Swift',
  cs: 'C#',
  csharp: 'C#',
  cpp: 'C++',
  c: 'C',
  php: 'PHP',
  sh: 'Shell',
  bash: 'Bash',
  zsh: 'Zsh',
  shell: 'Shell',
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  curl: 'cURL',
  http: 'HTTP',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  xml: 'XML',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  sql: 'SQL',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  md: 'Markdown',
  markdown: 'Markdown',
  dockerfile: 'Dockerfile',
  docker: 'Docker',
  nix: 'Nix',
  elixir: 'Elixir',
  ex: 'Elixir',
  dart: 'Dart',
  zig: 'Zig',
};

export function normalizeSyncKey(label: string): string {
  let s = String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '');
  while (s.endsWith('-')) s = s.slice(0, -1);
  return s;
}

interface ParsedCodeTab {
  label: string;
  lang: string;
  fenceMarkdown: string;
}

function parseFenceMeta(info: string, index: number): { label: string; lang: string; cleanedInfo: string } {
  let rest = info.trim();
  let label = '';

  // Support `bash [pnpm]` or `ts [config.ts]`
  const bracketMatch = rest.match(/\[([^\]]+)\]/);
  if (bracketMatch) {
    label = bracketMatch[1].trim();
    rest = (rest.slice(0, bracketMatch.index) + rest.slice((bracketMatch.index || 0) + bracketMatch[0].length)).trim();
  }

  // Support `ts title="config.ts"` or `ts title='config.ts'`
  if (!label) {
    const titleMatch = rest.match(/\btitle=(?:"([^"]+)"|'([^']+)'|(\S+))/i);
    if (titleMatch) {
      label = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim();
      rest = (rest.slice(0, titleMatch.index) + rest.slice((titleMatch.index || 0) + titleMatch[0].length)).trim();
    }
  }

  // Extract language token (first word)
  const langMatch = rest.match(/^([a-zA-Z0-9_+-]+)/);
  const lang = langMatch ? langMatch[1].toLowerCase() : '';

  if (!label) {
    label = LANG_LABELS[lang] || (lang ? lang.toUpperCase() : `Snippet ${index + 1}`);
  }

  return { label, lang, cleanedInfo: rest };
}

function extractCodeBlocks(raw: string): ParsedCodeTab[] {
  const lines = raw.split('\n');
  const tabs: ParsedCodeTab[] = [];

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let currentInfo = '';
  let bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inFence) {
      const openMatch = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
      if (openMatch) {
        inFence = true;
        fenceChar = openMatch[2][0];
        fenceLen = openMatch[2].length;
        currentInfo = openMatch[3].trim();
        bodyLines = [];
      }
    } else {
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(trimmed)) {
        const meta = parseFenceMeta(currentInfo, tabs.length);
        const fence = fenceChar.repeat(fenceLen);
        const fenceMarkdown = `${fence}${meta.cleanedInfo}\n${bodyLines.join('\n')}\n${fence}`;
        tabs.push({
          label: meta.label,
          lang: meta.lang,
          fenceMarkdown
        });
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        currentInfo = '';
        bodyLines = [];
      } else {
        bodyLines.push(line);
      }
    }
  }

  return tabs;
}

function codeGroupRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();
  const cleanContent = stripContainerComment(lineContent);

  const openMatch = cleanContent.match(/^:::\s*code-group(?:\s+(.*))?$/i);
  if (!openMatch) return false;
  if (silent) return true;

  let nextLine = startLine;
  let found = false;
  let fenceMarker: string | null = null;

  while (nextLine < endLine) {
    nextLine++;
    if (nextLine >= endLine) break;

    const nextStart = state.bMarks[nextLine] + state.tShift[nextLine];
    const nextMax = state.eMarks[nextLine];
    const nextContent = state.src.slice(nextStart, nextMax).trim();

    if (!fenceMarker) {
      const m = nextContent.match(/^(`{3,}|~{3,})/);
      if (m) fenceMarker = m[1];
    } else if (nextContent.startsWith(fenceMarker)) {
      fenceMarker = null;
    }

    if (!fenceMarker && /^:::\s*(?:\/code-group|endcode-group|\/)?$/i.test(nextContent)) {
      found = true;
      break;
    }
  }

  if (!found) return false;

  const headerInfo = (openMatch[1] || '').trim();
  const parsedHeader = parseContainerHeader(headerInfo, ['group']);
  const syncDisabled = parsedHeader.sync === 'false' || parsedHeader.sync === 'off' || /\bno-sync\b/i.test(headerInfo);
  const syncGroup = syncDisabled ? '' : (parsedHeader.group || parsedHeader.sync || 'auto');

  let rawBody = '';
  for (let i = startLine + 1; i < nextLine; i++) {
    rawBody += state.src.slice(state.bMarks[i], state.eMarks[i]) + '\n';
  }

  const codeTabs = extractCodeBlocks(rawBody);
  if (codeTabs.length === 0) return false;

  const openToken = state.push('code_group_open', 'div', 1);
  openToken.attrs = [['class', 'docmd-tabs docmd-code-group']];
  if (syncGroup) {
    openToken.attrs.push(['data-tab-sync', state.md.utils.escapeHtml(normalizeSyncKey(syncGroup) || 'auto')]);
  }

  state.push('code_group_nav_open', 'div', 1);
  codeTabs.forEach((tab, index) => {
    const navToken = state.push('code_group_nav_item', 'button', 0);
    const syncLabel = normalizeSyncKey(tab.label);
    navToken.attrs = [
      ['type', 'button'],
      ['class', `docmd-tabs-nav-item${index === 0 ? ' active' : ''}`],
      ['role', 'tab'],
      ['aria-selected', index === 0 ? 'true' : 'false'],
      ['data-tab-label', state.md.utils.escapeHtml(syncLabel)],
    ];
    if (tab.lang) {
      navToken.attrs.push(['data-lang', state.md.utils.escapeHtml(tab.lang)]);
    }
    navToken.content = tab.label;
  });
  state.push('code_group_nav_close', 'div', -1);

  state.push('code_group_content_open', 'div', 1);
  codeTabs.forEach((tab, index) => {
    const paneToken = state.push('code_group_pane_open', 'div', 1);
    paneToken.attrs = [
      ['class', `docmd-tab-pane${index === 0 ? ' active' : ''}`],
      ['role', 'tabpanel'],
      ['data-tab-label', state.md.utils.escapeHtml(normalizeSyncKey(tab.label))],
    ];

    const oldInside = state.env.isInsideContainer;
    state.env.isInsideContainer = true;
    const rendered = state.md.render(tab.fenceMarkdown, state.env);
    state.env.isInsideContainer = oldInside;

    const htmlToken = state.push('html_block', '', 0);
    htmlToken.content = rendered;

    state.push('code_group_pane_close', 'div', -1);
  });
  state.push('code_group_content_close', 'div', -1);
  state.push('code_group_close', 'div', -1);

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'code-group',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_code_group', codeGroupRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });

    md.renderer.rules.code_group_open = (tokens: any, idx: number, options: any, env: any, self: any) =>
      `<div${self.renderAttrs(tokens[idx])}>`;
    md.renderer.rules.code_group_close = () => '</div>\n';
    md.renderer.rules.code_group_nav_open = () => '<div class="docmd-tabs-nav" role="tablist">';
    md.renderer.rules.code_group_nav_close = () => '</div>';
    md.renderer.rules.code_group_nav_item = (tokens: any, idx: number, options: any, env: any, self: any) => {
      const label = md.utils.escapeHtml(tokens[idx].content);
      return `<button${self.renderAttrs(tokens[idx])}><span>${label}</span></button>`;
    };
    md.renderer.rules.code_group_content_open = () => '<div class="docmd-tabs-content">';
    md.renderer.rules.code_group_content_close = () => '</div>';
    md.renderer.rules.code_group_pane_open = (tokens: any, idx: number, options: any, env: any, self: any) =>
      `<div${self.renderAttrs(tokens[idx])}>`;
    md.renderer.rules.code_group_pane_close = () => '</div>';
  }
};
