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

interface TreeNode {
  name: string;
  comment: string;
  isFolder: boolean;
  isHighlighted: boolean;
  isEllipsis: boolean;
  children: TreeNode[];
  indent: number;
}

const FOLDER_SVG = '<svg class="docmd-ft-icon is-folder" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';
const FILE_SVG = '<svg class="docmd-ft-icon is-file" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>';
const CODE_FILE_SVG = '<svg class="docmd-ft-icon is-code" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/></svg>';

const CODE_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.yaml', '.yml', '.toml', '.rs', '.go', '.py', '.css', '.html', '.ejs', '.sh']);

function iconForNode(node: TreeNode): string {
  if (node.isEllipsis) return '<span class="docmd-ft-ellipsis" aria-hidden="true">…</span>';
  if (node.isFolder) return FOLDER_SVG;
  const dot = node.name.lastIndexOf('.');
  const ext = dot >= 0 ? node.name.slice(dot).toLowerCase() : '';
  return CODE_EXTS.has(ext) ? CODE_FILE_SVG : FILE_SVG;
}

function parseTreeLines(rawBody: string): TreeNode[] {
  const lines = rawBody.split('\n');
  const roots: TreeNode[] = [];
  const stack: TreeNode[] = [];

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const match = rawLine.match(/^(\s*)(?:[-*+]\s+)?(.+)$/);
    if (!match) continue;

    const indent = match[1].replace(/\t/g, '  ').length;
    let text = match[2].trim();
    if (!text) continue;

    // Extract inline `# comment`
    let comment = '';
    const commentMatch = text.match(/^(.*?)\s+#\s*(.+)$/);
    if (commentMatch) {
      text = commentMatch[1].trim();
      comment = commentMatch[2].trim();
    }

    // Highlighted syntax: **name** or *name*
    let isHighlighted = false;
    if ((text.startsWith('**') && text.endsWith('**') && text.length > 4)) {
      isHighlighted = true;
      text = text.slice(2, -2).trim();
    } else if (text.startsWith('*') && text.endsWith('*') && text.length > 2) {
      isHighlighted = true;
      text = text.slice(1, -1).trim();
    }

    const isEllipsis = text === '...' || text === '…';
    const isFolder = !isEllipsis && text.endsWith('/');

    const node: TreeNode = {
      name: text,
      comment,
      isFolder,
      isHighlighted,
      isEllipsis,
      children: [],
      indent,
    };

    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      const parent = stack[stack.length - 1];
      parent.isFolder = true;
      parent.children.push(node);
    }
    stack.push(node);
  }

  return roots;
}

function renderNodes(nodes: TreeNode[], escapeHtml: (s: string) => string): string {
  if (!nodes.length) return '';
  const items = nodes.map((node) => {
    const classes = ['docmd-ft-item'];
    if (node.isFolder) classes.push('is-dir');
    else if (node.isEllipsis) classes.push('is-placeholder');
    else classes.push('is-file');
    if (node.isHighlighted) classes.push('is-highlighted');

    const icon = iconForNode(node);
    const label = node.isEllipsis
      ? `<span class="docmd-ft-name">${escapeHtml(node.comment || 'more files')}</span>`
      : `<span class="docmd-ft-name">${escapeHtml(node.name)}</span>`;
    const commentHtml = !node.isEllipsis && node.comment
      ? `<span class="docmd-ft-comment">${escapeHtml(node.comment)}</span>`
      : '';

    const childrenHtml = node.children.length > 0
      ? `<ul class="docmd-ft-list">${renderNodes(node.children, escapeHtml)}</ul>`
      : '';

    return `<li class="${classes.join(' ')}"><div class="docmd-ft-row">${icon}${label}${commentHtml}</div>${childrenHtml}</li>`;
  }).join('');

  return items;
}

function filetreeRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();
  const cleanContent = stripContainerComment(lineContent);

  const openMatch = cleanContent.match(/^:::\s*filetree(?:\s+(.*))?$/i);
  if (!openMatch) return false;
  if (silent) return true;

  let nextLine = startLine;
  let found = false;
  while (nextLine < endLine) {
    nextLine++;
    if (nextLine >= endLine) break;
    const nextStart = state.bMarks[nextLine] + state.tShift[nextLine];
    const nextMax = state.eMarks[nextLine];
    const nextContent = state.src.slice(nextStart, nextMax).trim();
    if (/^:::\s*(?:\/filetree|endfiletree|\/)?$/i.test(nextContent)) {
      found = true;
      break;
    }
  }
  if (!found) return false;

  const parsed = parseContainerHeader((openMatch[1] || '').trim(), ['title']);
  const title = parsed.title || '';

  let rawBody = '';
  for (let i = startLine + 1; i < nextLine; i++) {
    rawBody += state.src.slice(state.bMarks[i], state.eMarks[i]) + '\n';
  }

  const roots = parseTreeLines(rawBody);
  const esc = state.md.utils.escapeHtml;
  const headerHtml = title
    ? `<div class="docmd-ft-header">${FOLDER_SVG}<span>${esc(title)}</span></div>`
    : '';

  const token = state.push('html_block', '', 0);
  token.content = `<div class="docmd-container docmd-filetree">${headerHtml}<ul class="docmd-ft-list docmd-ft-root">${renderNodes(roots, esc)}</ul></div>\n`;

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'filetree',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_filetree', filetreeRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });
  }
};
