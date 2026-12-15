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

import fs from 'node:fs';
import path from 'node:path';
import { parseContainerHeader, stripContainerComment } from '../utils/container-helper.js';

const DENIED_SECRET_BASENAMES = new Set([
  '.env', '.npmrc', '.yarnrc', '.yarnrc.yml', '.pypirc', '.netrc',
  'id_rsa', 'id_ed25519', 'id_ecdsa', 'id_dsa',
]);
const DENIED_SECRET_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore']);

function isSecretFile(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, '/');
  const base = path.basename(norm).toLowerCase();
  if (
    DENIED_SECRET_BASENAMES.has(base) ||
    base.startsWith('.env.') ||
    base.startsWith('id_rsa') ||
    base.startsWith('id_ed25519') ||
    base === 'docmd.config.js' ||
    base === 'docmd.config.ts' ||
    base === 'docmd.config.mjs' ||
    base === 'docmd.config.json' ||
    base === 'package.json' ||
    base === 'package-lock.json' ||
    base === 'pnpm-lock.yaml'
  ) {
    return true;
  }
  if (DENIED_SECRET_EXTS.has(path.extname(base))) return true;
  if (/(?:^|\/)\.(?:git|threads)(?:\/|$)/.test(norm)) return true;
  return false;
}

/**
 * Safely reads a source file strictly inside the project root (CWE-22 / CWE-59).
 */
function trimDelimiters(raw: string): string {
  let start = 0;
  let end = raw.length;
  while (start < end && '<\'"'.includes(raw[start])) start++;
  while (end > start && '>\'"'.includes(raw[end - 1])) end--;
  return raw.slice(start, end).trim();
}

function resolveSafeDiffFile(srcPath: string, envFilePath?: string): { code: string; filename: string } | null {
  if (!srcPath || typeof fs?.existsSync !== 'function') return null;
  const cleanPath = trimDelimiters(srcPath);
  if (!cleanPath) return null;

  const projectRoot = path.resolve(process.cwd());
  const realRoot = typeof fs.realpathSync === 'function'
    ? (() => { try { return fs.realpathSync(projectRoot); } catch { return projectRoot; } })()
    : projectRoot;
  const rootPrefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  const logicalPrefix = projectRoot.endsWith(path.sep) ? projectRoot : projectRoot + path.sep;

  const docDir = envFilePath ? path.dirname(envFilePath) : '';
  const rawCandidates = [
    docDir ? path.resolve(docDir, cleanPath) : null,
    path.resolve(projectRoot, cleanPath),
    docDir ? path.resolve(docDir, '..', cleanPath) : null,
  ].filter(Boolean) as string[];

  for (const rawCandidate of rawCandidates) {
    if (rawCandidate !== projectRoot && !rawCandidate.startsWith(logicalPrefix)) continue;
    if (isSecretFile(rawCandidate)) continue;
    if (!fs.existsSync(rawCandidate)) continue;

    let realCandidate: string;
    try {
      realCandidate = typeof fs.realpathSync === 'function' ? fs.realpathSync(rawCandidate) : path.resolve(rawCandidate);
    } catch {
      continue;
    }
    if (realCandidate !== realRoot && !realCandidate.startsWith(rootPrefix)) continue;
    if (isSecretFile(realCandidate)) continue;

    try {
      const stat = fs.statSync(realCandidate);
      if (stat.isFile() && stat.size <= 512 * 1024) {
        return {
          code: fs.readFileSync(realCandidate, 'utf8'),
          filename: path.basename(realCandidate),
        };
      }
    } catch {
      // continue
    }
  }
  return null;
}

interface DiffOp {
  type: 'equal' | 'add' | 'remove';
  line: string;
  oldNum: number | null;
  newNum: number | null;
}

/**
 * Deterministic zero-dependency LCS line diff.
 * Falls back cleanly to linear replacement for very large files (>600 lines) to guarantee O(1) memory bounds.
 */
export function computeLineDiff(beforeText: string, afterText: string): DiffOp[] {
  const a = beforeText.replace(/\r\n/g, '\n').split('\n');
  const b = afterText.replace(/\r\n/g, '\n').split('\n');

  // Drop single trailing empty line artifact from fenced blocks
  if (a.length === 1 && a[0] === '') a.length = 0;
  if (b.length === 1 && b[0] === '') b.length = 0;

  const n = a.length;
  const m = b.length;

  // Guard against quadratic blowup on massive inputs
  if (n * m > 360000) {
    const ops: DiffOp[] = [];
    for (let i = 0; i < n; i++) ops.push({ type: 'remove', line: a[i], oldNum: i + 1, newNum: null });
    for (let j = 0; j < m; j++) ops.push({ type: 'add', line: b[j], oldNum: null, newNum: j + 1 });
    return ops;
  }

  // Classic DP table for LCS
  const dp: Int32Array[] = new Array(n + 1);
  for (let i = 0; i <= n; i++) dp[i] = new Int32Array(m + 1);

  for (let i = n - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    const aLine = a[i];
    for (let j = m - 1; j >= 0; j--) {
      if (aLine === b[j]) {
        row[j] = nextRow[j + 1] + 1;
      } else {
        row[j] = nextRow[j] >= row[j + 1] ? nextRow[j] : row[j + 1];
      }
    }
  }

  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'equal', line: a[i], oldNum: i + 1, newNum: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'remove', line: a[i], oldNum: i + 1, newNum: null });
      i++;
    } else {
      ops.push({ type: 'add', line: b[j], oldNum: null, newNum: j + 1 });
      j++;
    }
  }
  while (i < n) {
    ops.push({ type: 'remove', line: a[i], oldNum: i + 1, newNum: null });
    i++;
  }
  while (j < m) {
    ops.push({ type: 'add', line: b[j], oldNum: null, newNum: j + 1 });
    j++;
  }

  return ops;
}

interface ExtractedBlock {
  label: string;
  code: string;
}

function extractTwoFences(raw: string): ExtractedBlock[] {
  const lines = raw.split('\n');
  const blocks: ExtractedBlock[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let info = '';
  let body: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inFence) {
      const m = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
      if (m) {
        inFence = true;
        fenceChar = m[2][0];
        fenceLen = m[2].length;
        info = m[3].trim();
        body = [];
      }
    } else {
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(trimmed)) {
        let label = '';
        const bracketMatch = info.match(/\[([^\]]+)\]/);
        if (bracketMatch) label = bracketMatch[1].trim();
        else {
          const titleMatch = info.match(/\btitle=(?:"([^"]+)"|'([^']+)'|(\S+))/i);
          if (titleMatch) label = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim();
        }
        blocks.push({ label, code: body.join('\n') });
        inFence = false;
        body = [];
      } else {
        body.push(line);
      }
    }
  }
  return blocks;
}

function buildSplitRows(ops: DiffOp[]): Array<{ left: DiffOp | null; right: DiffOp | null }> {
  const rows: Array<{ left: DiffOp | null; right: DiffOp | null }> = [];
  let idx = 0;
  while (idx < ops.length) {
    const op = ops[idx];
    if (op.type === 'equal') {
      rows.push({ left: op, right: op });
      idx++;
    } else {
      const removes: DiffOp[] = [];
      const adds: DiffOp[] = [];
      while (idx < ops.length && ops[idx].type !== 'equal') {
        if (ops[idx].type === 'remove') removes.push(ops[idx]);
        else adds.push(ops[idx]);
        idx++;
      }
      const maxLen = Math.max(removes.length, adds.length);
      for (let k = 0; k < maxLen; k++) {
        rows.push({ left: removes[k] || null, right: adds[k] || null });
      }
    }
  }
  return rows;
}

function renderDiffHtml(
  ops: DiffOp[],
  opts: { title: string; beforeLabel: string; afterLabel: string; initialView: 'unified' | 'split' },
  escapeHtml: (s: string) => string
): string {
  let additions = 0;
  let deletions = 0;
  for (const op of ops) {
    if (op.type === 'add') additions++;
    else if (op.type === 'remove') deletions++;
  }

  const headerTitle = opts.title
    ? `<span class="docmd-diff-title">${escapeHtml(opts.title)}</span>`
    : `<span class="docmd-diff-title"><span class="docmd-diff-file-old">${escapeHtml(opts.beforeLabel)}</span><span class="docmd-diff-arrow" aria-hidden="true">→</span><span class="docmd-diff-file-new">${escapeHtml(opts.afterLabel)}</span></span>`;

  const unifiedRows = ops.map((op) => {
    const cls = op.type === 'add' ? 'is-add' : op.type === 'remove' ? 'is-remove' : 'is-equal';
    const marker = op.type === 'add' ? '+' : op.type === 'remove' ? '-' : ' ';
    const oldN = op.oldNum !== null ? String(op.oldNum) : '';
    const newN = op.newNum !== null ? String(op.newNum) : '';
    return `<tr class="docmd-diff-row ${cls}"><td class="docmd-diff-ln">${oldN}</td><td class="docmd-diff-ln">${newN}</td><td class="docmd-diff-sign">${marker}</td><td class="docmd-diff-code"><code>${escapeHtml(op.line) || ' '}</code></td></tr>`;
  }).join('');

  const splitRows = buildSplitRows(ops).map(({ left, right }) => {
    const lCls = !left ? 'is-empty' : left.type === 'remove' ? 'is-remove' : 'is-equal';
    const rCls = !right ? 'is-empty' : right.type === 'add' ? 'is-add' : 'is-equal';
    const lSign = left?.type === 'remove' ? '-' : ' ';
    const rSign = right?.type === 'add' ? '+' : ' ';
    return `<tr class="docmd-diff-split-row">` +
      `<td class="docmd-diff-ln ${lCls}">${left?.oldNum ?? ''}</td>` +
      `<td class="docmd-diff-sign ${lCls}">${left ? lSign : ''}</td>` +
      `<td class="docmd-diff-code ${lCls}"><code>${left ? (escapeHtml(left.line) || ' ') : ''}</code></td>` +
      `<td class="docmd-diff-ln docmd-diff-split-mid ${rCls}">${right?.newNum ?? ''}</td>` +
      `<td class="docmd-diff-sign ${rCls}">${right ? rSign : ''}</td>` +
      `<td class="docmd-diff-code ${rCls}"><code>${right ? (escapeHtml(right.line) || ' ') : ''}</code></td>` +
      `</tr>`;
  }).join('');

  const view = opts.initialView === 'split' ? 'split' : 'unified';

  return `<div class="docmd-container docmd-diff" data-diff-view="${view}">` +
    `<div class="docmd-diff-header">` +
      `${headerTitle}` +
      `<div class="docmd-diff-meta">` +
        `<span class="docmd-diff-stats"><span class="docmd-diff-stat-add">+${additions}</span><span class="docmd-diff-stat-del">-${deletions}</span></span>` +
        `<div class="docmd-diff-toggle" role="group" aria-label="Diff view">` +
          `<button type="button" class="docmd-diff-mode-btn${view === 'unified' ? ' active' : ''}" data-diff-mode="unified">Unified</button>` +
          `<button type="button" class="docmd-diff-mode-btn${view === 'split' ? ' active' : ''}" data-diff-mode="split">Split</button>` +
        `</div>` +
      `</div>` +
    `</div>` +
    `<div class="docmd-diff-body">` +
      `<div class="docmd-diff-pane docmd-diff-unified"><table class="docmd-diff-table"><tbody>${unifiedRows}</tbody></table></div>` +
      `<div class="docmd-diff-pane docmd-diff-split"><table class="docmd-diff-table"><tbody>${splitRows}</tbody></table></div>` +
    `</div>` +
  `</div>\n`;
}

function diffRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();
  const cleanContent = stripContainerComment(lineContent);

  const openMatch = cleanContent.match(/^:::\s*diff(?:\s+(.*))?$/i);
  if (!openMatch) return false;
  if (silent) return true;

  let headerRest = (openMatch[1] || '').trim();
  const isInlineSelfClose = /(?:\s|^)(?:\/:::|:::|\/diff)\s*$/i.test(headerRest);
  if (isInlineSelfClose) {
    headerRest = headerRest.replace(/(?:\s|^)(?:\/:::|:::|\/diff)\s*$/i, '').trim();
  }

  let nextLine = startLine;
  let rawBody = '';

  if (!isInlineSelfClose) {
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

      if (!fenceMarker && /^:::\s*(?:\/diff|enddiff|\/)?$/i.test(nextContent)) {
        found = true;
        break;
      }
    }
    if (!found) return false;

    for (let i = startLine + 1; i < nextLine; i++) {
      rawBody += state.src.slice(state.bMarks[i], state.eMarks[i]) + '\n';
    }
  }

  const parsed = parseContainerHeader(headerRest, ['title']);
  const title = parsed.title || '';
  const initialView: 'unified' | 'split' = parsed.view === 'split' || parsed.mode === 'split' ? 'split' : 'unified';

  let beforeCode = '';
  let afterCode = '';
  let beforeLabel = parsed.beforeLabel || parsed.old || 'Before';
  let afterLabel = parsed.afterLabel || parsed.new || 'After';

  const beforeFileAttr = parsed.before || parsed.from;
  const afterFileAttr = parsed.after || parsed.to;

  if (beforeFileAttr && afterFileAttr) {
    const envFilePath = state.env?.filePath || state.env?.sourcePath;
    const f1 = resolveSafeDiffFile(beforeFileAttr, envFilePath);
    const f2 = resolveSafeDiffFile(afterFileAttr, envFilePath);
    if (!f1 || !f2) {
      const token = state.push('html_block', '', 0);
      token.content = `<div class="docmd-container callout callout-warning"><div class="callout-content"><p>Diff source file could not be resolved safely inside the project root.</p></div></div>\n`;
      state.line = nextLine + 1;
      return true;
    }
    beforeCode = f1.code;
    afterCode = f2.code;
    beforeLabel = parsed.beforeLabel || f1.filename;
    afterLabel = parsed.afterLabel || f2.filename;
  } else {
    const blocks = extractTwoFences(rawBody);
    if (blocks.length < 2) return false;
    beforeCode = blocks[0].code;
    afterCode = blocks[1].code;
    if (blocks[0].label) beforeLabel = blocks[0].label;
    if (blocks[1].label) afterLabel = blocks[1].label;
  }

  const ops = computeLineDiff(beforeCode, afterCode);
  const token = state.push('html_block', '', 0);
  token.content = renderDiffHtml(
    ops,
    { title, beforeLabel, afterLabel, initialView },
    state.md.utils.escapeHtml
  );

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'diff',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_diff', diffRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });
  }
};
