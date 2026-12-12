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
import { parseContainerHeader, stripContainerComment } from '../utils/container-helper.js';

function isSafeImageSrc(src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  if (/^https?:\/\//i.test(s)) return true;
  if (s.startsWith('/') || s.startsWith('./') || s.startsWith('../')) return true;
  // Relative path without protocol scheme
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return true;
  return false;
}

function tileRule(state: any, startLine: number, endLine: number, silent: boolean) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const lineContent = state.src.slice(start, max).trim();
  const cleanContent = stripContainerComment(lineContent);

  const openMatch = cleanContent.match(/^:::\s*(?:tile|preview-tile)(?:\s+(.*))?$/i);
  if (!openMatch) return false;
  if (silent) return true;

  let headerRest = (openMatch[1] || '').trim();
  const isInlineSelfClose = /(?:\s|^)(?:\/:::|:::|\/(?:tile|preview-tile))\s*$/i.test(headerRest);
  if (isInlineSelfClose) {
    headerRest = headerRest.replace(/(?:\s|^)(?:\/:::|:::|\/(?:tile|preview-tile))\s*$/i, '').trim();
  }

  let nextLine = startLine;
  const bodyLines: string[] = [];

  if (!isInlineSelfClose) {
    let found = false;
    let depth = 1;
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

      if (!fenceMarker) {
        const selfClose = /(?:\s|^)(?:\/:::|:::|\/[a-zA-Z0-9_-]+)\s*$/i.test(nextContent);
        if (nextContent.match(/^:::\s*[a-zA-Z]/) && !nextContent.match(/^:::\s*(button|embed|tag)\b/) && !selfClose) {
          depth++;
        } else if (nextContent.match(/^:::\s*(?:\/.*|end.*)?$/)) {
          depth--;
          if (depth === 0) {
            found = true;
            break;
          }
        }
      }
    }
    if (!found) return false;

    for (let i = startLine + 1; i < nextLine; i++) {
      bodyLines.push(state.src.slice(state.bMarks[i], state.eMarks[i]));
    }
  }

  const parsed = parseContainerHeader(headerRest, ['title', 'url']);
  const title = parsed.title || parsed.label || '';
  const rawUrl = parsed.url || parsed.href || parsed.link || '';
  const icon = parsed.icon || '';
  const image = parsed.image || parsed.img || parsed.cover || '';
  const badge = parsed.badge || parsed.tag || '';
  const cta = parsed.cta || '';
  const descAttr = parsed.description || parsed.desc || '';

  const esc = state.md.utils.escapeHtml;
  const rawBody = bodyLines.join('\n').trim() || descAttr;

  let bodyHtml = '';
  if (rawBody) {
    const oldInside = state.env.isInsideContainer;
    state.env.isInsideContainer = true;
    bodyHtml = state.md.render(rawBody, state.env);
    state.env.isInsideContainer = oldInside;
  }

  let mediaHtml = '';
  if (image && isSafeImageSrc(image)) {
    const resolvedImg = processHref(image, state).href;
    mediaHtml = `<div class="docmd-tile-media"><img src="${esc(resolvedImg)}" alt="${esc(title || 'Preview')}" loading="lazy" decoding="async" /></div>`;
  }

  const iconSvg = icon ? renderIcon(icon, { class: 'tile-icon-svg' }) : '';
  let stageHtml = '';
  let inlineIconHtml = '';
  if (iconSvg && !mediaHtml) {
    stageHtml = `<div class="docmd-tile-stage" aria-hidden="true"><span class="docmd-tile-icon">${iconSvg}</span></div>`;
  } else if (iconSvg) {
    inlineIconHtml = `<span class="docmd-tile-icon is-inline" aria-hidden="true">${iconSvg}</span>`;
  }
  const badgeHtml = badge
    ? `<span class="docmd-tile-badge">${esc(badge)}</span>`
    : '';

  const renderedTitle = title ? state.md.renderInline(title) : '';

  let hasLink = false;
  let safeHref = '';
  let targetAttr = '';
  let isExternal = false;
  if (rawUrl) {
    const resolved = processHref(rawUrl, state);
    if (resolved.href && resolved.href !== '#') {
      hasLink = true;
      safeHref = esc(resolved.href);
      isExternal = Boolean(resolved.isExternal);
      targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    }
  }

  const arrowSvg = isExternal
    ? '<svg class="docmd-tile-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>'
    : '<svg class="docmd-tile-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';

  const footerHtml = (cta || hasLink)
    ? `<div class="docmd-tile-footer"><span class="docmd-tile-cta">${esc(cta || (isExternal ? 'Open' : 'Explore'))}</span>${arrowSvg}</div>`
    : '';

  const classes = ['docmd-container', 'docmd-tile'];
  if (hasLink) classes.push('has-link');
  if (mediaHtml) classes.push('has-media');
  if (stageHtml) classes.push('has-icon');

  const inner =
    `${mediaHtml || stageHtml}` +
    `<div class="docmd-tile-body">` +
      `<div class="docmd-tile-head">` +
        `${inlineIconHtml}` +
        `<div class="docmd-tile-titles">` +
          (renderedTitle ? `<div class="docmd-tile-title">${renderedTitle}</div>` : '') +
        `</div>` +
        `${badgeHtml}` +
      `</div>` +
      (bodyHtml ? `<div class="docmd-tile-desc">${bodyHtml}</div>` : '') +
      `${footerHtml}` +
    `</div>`;

  const token = state.push('html_block', '', 0);
  token.content = hasLink
    ? `<a class="${classes.join(' ')}" href="${safeHref}"${targetAttr}>${inner}</a>\n`
    : `<div class="${classes.join(' ')}">${inner}</div>\n`;

  state.line = nextLine + 1;
  return true;
}

export default {
  name: 'tile',
  setup(md: any) {
    md.block.ruler.before('fence', 'docmd_tile', tileRule, {
      alt: ['paragraph', 'reference', 'blockquote', 'list']
    });
  }
};
