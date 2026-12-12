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

import { createDepthTrackingContainer } from './common-containers.js';
import { parseContainerHeader } from '../utils/container-helper.js';

function renderParamOpen(md: any, tokens: any, idx: number, variant: string): string {
  const rawInfo = (tokens[idx].info || '').trim();
  const parsed = parseContainerHeader(rawInfo, ['name', 'type', 'flag1', 'flag2']);

  const name = parsed.name || parsed.title || '';
  const type = parsed.type || '';
  const defaultVal = parsed.default ?? '';
  const location = parsed.in || parsed.location || '';

  const flags = new Set(
    [parsed.flag1, parsed.flag2]
      .filter(Boolean)
      .map((f) => f.toLowerCase())
  );

  const isRequired = parsed.required === 'true' || flags.has('required') || /(?:^|\s)required(?:\s|$)/i.test(rawInfo);
  const isDeprecated = parsed.deprecated === 'true' || flags.has('deprecated') || /(?:^|\s)deprecated(?:\s|$)/i.test(rawInfo);
  const isOptional = !isRequired && (parsed.optional === 'true' || flags.has('optional') || /(?:^|\s)optional(?:\s|$)/i.test(rawInfo));

  const esc = md.utils.escapeHtml;
  const variantCls = variant === 'response-field' ? ' docmd-param-response' : '';

  const badges: string[] = [];
  if (type) badges.push(`<span class="docmd-param-type">${esc(type)}</span>`);
  if (location) badges.push(`<span class="docmd-param-in">${esc(location)}</span>`);
  if (isRequired) badges.push('<span class="docmd-param-badge is-required">required</span>');
  else if (isOptional) badges.push('<span class="docmd-param-badge is-optional">optional</span>');
  if (isDeprecated) badges.push('<span class="docmd-param-badge is-deprecated">deprecated</span>');
  if (defaultVal !== '') {
    badges.push(`<span class="docmd-param-default">default: <code>${esc(defaultVal)}</code></span>`);
  }

  return `<div class="docmd-container docmd-param${variantCls}">` +
    `<div class="docmd-param-header">` +
      (name ? `<code class="docmd-param-name">${esc(name)}</code>` : '') +
      (badges.length ? `<div class="docmd-param-meta">${badges.join('')}</div>` : '') +
    `</div>` +
    `<div class="docmd-param-body">\n`;
}

export default {
  name: 'param',
  setup(md: any) {
    for (const alias of ['param', 'field', 'response-field']) {
      createDepthTrackingContainer(
        md,
        alias,
        (tokens: any, idx: number) => renderParamOpen(md, tokens, idx, alias),
        () => '</div></div>\n'
      );
    }
  }
};
