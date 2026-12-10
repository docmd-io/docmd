/**
 * --------------------------------------------------------------------
 * docmd : the minimalist, zero-config documentation generator.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 *
 * A line that starts with `<https://...>` or `<name@host>` is a link,
 * not an HTML block.
 *
 * Run: `pnpm --filter @docmd/parser test`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor } from '../dist/index.js';

const render = (src, config) => createMarkdownProcessor(config).render(src);
const hrefs = (html) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1]);

test('a paragraph can start with a URL autolink', () => {
  const html = render('<https://example.com/a> has the **full guide**.');
  assert.deepEqual(hrefs(html), ['https://example.com/a']);
  assert.match(html, /^<p><a .*<strong>full guide<\/strong>\.<\/p>/);
});

test('a paragraph can start with an email autolink', () => {
  assert.deepEqual(hrefs(render('<help@example.com>')), ['mailto:help@example.com']);
  assert.deepEqual(hrefs(render('<mailto:help@example.com>')), ['mailto:help@example.com']);
});

test('list items that start with an autolink stay separate', () => {
  const html = render('- <https://example.com/a>\n- <help@example.com>\n- **last**');
  assert.deepEqual(hrefs(html), ['https://example.com/a', 'mailto:help@example.com']);
  assert.equal(html.match(/<li>/g).length, 3);
  assert.match(html, /<strong>last<\/strong>/);
});

test('a blockquote can start with an autolink', () => {
  assert.deepEqual(hrefs(render('> <https://example.com/a>')), ['https://example.com/a']);
});

test('lines that start with a tag are still HTML blocks', () => {
  for (const src of [
    '<div class="box">\n\n<p>*raw*</p>\n\n</div>',
    '</div>',
    '<br/>',
    '<my-tag>*raw*</my-tag>',
    '<a\n  href="https://example.com">*raw*</a>',
    '<a href="https://example.com">*raw*</a>',
    '<a/href="https://example.com">*raw*</a>',
    '<img/src=icon@2x.png>',
    '<svg:rect>',
    '<svg:rect width="1"/>',
    '<Tabs.Item>*raw*</Tabs.Item>',
    '<div',
    '<div>\n<https://example.com>\n</div>'
  ]) {
    assert.equal(render(src), src, src);
  }
});

test('unsafe schemes at the start of a line do not become links', () => {
  for (const url of [
    'javascript:alert(1)',
    'javascript://example.com/%0aalert(1)',
    'vbscript:x',
    'data:text/html,x',
    'data://text/html,https://example.com',
    'file:///etc/hosts'
  ]) {
    assert.equal(render(`<${url}>`), `<${url}>`);
  }
});
