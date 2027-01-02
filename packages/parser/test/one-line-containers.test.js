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
 */

// A block that ends on its own line (`::: tile "T" /:::`, `::: color #hex`)
// has no closing `:::` further down, so the block around it must not wait
// for one.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor, processContent } from '../dist/index.js';

const MARK = 'PLACEHOLDER';

function render(source) {
  const result = processContent(source, createMarkdownProcessor({}), {}, {});
  assert.ok(result, 'processContent returned null');
  return result.htmlContent;
}

const ONE_LINE = {
  'tile /:::': '::: tile "Guide" url:"/guide" /:::',
  'tile :::': '::: tile "Guide" url:"/guide" :::',
  'tile /tile': '::: tile "Guide" url:"/guide" /tile',
  'tile /::: # comment': '::: tile "Guide" url:"/guide" /::: # comment',
  'color': '::: color #ff0000 "Red"',
  'color, label first': '::: color "Red" #ff0000',
  'color rgb()': '::: color rgb(255, 0, 0) "Red"',
  'color /:::': '::: color #ff0000 "Red" /:::',
  'swatch': '::: swatch #ff0000 "Red"',
  'icon': '::: icon rocket'
};

const WRAPPERS = {
  'callout': (x) => `::: callout info "C"\n${x}\n\nafter\n:::`,
  'card': (x) => `::: card "C"\n${x}\n\nafter\n:::`,
  'collapsible': (x) => `::: collapsible "C"\n${x}\n\nafter\n:::`,
  'grids': (x) => `::: grids\n::: grid\n${x}\n:::\n::: grid\nafter\n:::\n:::`,
  'tile with a body': (x) => `::: tile "Outer"\n${x}\n\nafter\n:::`,
  'steps': (x) => `::: steps\n::: step "A"\n${x}\n:::\n::: step "B"\nafter\n:::\n:::`,
  'tabs': (x) => `::: tabs\n::: tab "A"\n${x}\n:::\n::: tab "B"\nafter\n:::\n:::`,
  'tabs (==)': (x) => `::: tabs\n== tab "A"\n${x}\n== tab "B"\nafter\n:::`,
  'changelog': (x) => `::: changelog\n::: log "v2"\n${x}\n:::\n::: log "v1"\nafter\n:::\n:::`,
  'changelog (==)': (x) => `::: changelog\n== v2\n${x}\n== v1\nafter\n:::`,
  'hero': (x) => `::: hero\n${x}\n\nafter\n:::`,
  'hero slider': (x) => `::: hero layout:slider\n::: slide\n${x}\n:::\n::: slide\nafter\n:::\n:::`,
  'hero slider (==)': (x) => `::: hero layout:slider\n== slide\n${x}\n== slide\nafter\n:::`
};

/** `block` inside `wrap` must give the same page as `block` on its own, put in the same place. */
function assertRendersInside(wrap, block) {
  const expected = render(`${wrap(MARK)}\n\nend`);
  assert.equal(expected.split(`<p>${MARK}</p>`).length, 2, 'the wrapper must show its content once');
  const alone = render(block).trim();
  assert.ok(!alone.includes(':::'), 'the block must render on its own');
  const squash = (html) => html.replace(/\s+/g, ' ').replace(/> </g, '><');
  assert.equal(
    squash(render(`${wrap(block)}\n\nend`)),
    squash(expected.replace(`<p>${MARK}</p>`, () => alone))
  );
}

for (const [wrapName, wrap] of Object.entries(WRAPPERS)) {
  test(`${wrapName}: a block that ends on its own line does not open a level`, () => {
    for (const block of Object.values(ONE_LINE)) assertRendersInside(wrap, block);
  });
}

test('steps written as a numbered list keep a tile and a color inside their step', () => {
  for (const block of [ONE_LINE['tile /:::'], ONE_LINE.color, ONE_LINE['color /:::']]) {
    const html = render(`::: steps\n1. **One**\n\n   ${block}\n\n2. **Two**\n\n   after\n:::\n\nend`);
    assert.equal(html.match(/<li class="step-item"/g)?.length, 2);
    assert.ok(!html.includes(':::'), html);
  }
});

test('three levels deep: every pair of wrappers around a tile and a color', () => {
  const indentFree = Object.entries(WRAPPERS).filter(([name]) => !name.includes('=='));
  for (const [, outer] of indentFree) {
    for (const [, inner] of indentFree) {
      if (outer === inner) continue;
      for (const block of [ONE_LINE['tile /:::'], ONE_LINE.color]) {
        const html = render(`${outer(inner(block))}\n\nend`);
        assert.ok(!html.includes(':::'), `${outer(inner(block))}\n\n${html}`);
      }
    }
  }
});

test('a block with a body still needs its own closing mark', () => {
  for (const [name, wrap] of Object.entries(WRAPPERS)) {
    for (const block of ['::: tile "Guide" url:"/guide"\nbody\n:::', '::: callout tip\nbody\n:::']) {
      const html = render(`${wrap(block)}\n\nend`);
      assert.ok(!html.includes(':::'), name);
      assert.ok(html.indexOf('body') < html.indexOf('after'), name);
    }
  }
});

test('a list of colors with a body is not taken for a single color', () => {
  const block = '::: colors\n#ff0000 "Red"\n#00ff00 "Green"\n:::';
  for (const wrap of Object.values(WRAPPERS)) assertRendersInside(wrap, block);
});

test('a title that ends in a slash word does not close its block', () => {
  const block = '::: details How to use /compact\nbody\n:::';
  const alone = render(block);
  assert.match(alone, /<details[\s\S]*<p>body<\/p>[\s\S]*<\/details>/);
  assert.ok(!alone.includes(':::'), alone);
  for (const wrap of Object.values(WRAPPERS)) assertRendersInside(wrap, block);
  assertRendersInside((x) => `::: tabs\n::: tab "Only"\n${x}\n:::\n:::`, block);
});

test('a tile with a one-word address keeps its body', () => {
  const html = render('::: tile "Guide" /guide\nbody\n:::\n\nend');
  assert.match(html, /href="\/guide\/"[\s\S]*<p>body<\/p>/);
  assert.ok(!html.includes(':::'), html);
});

test('a block can still close itself by its own name or its alias', () => {
  const blocks = ['::: tile "Guide" /preview-tile', '::: preview-tile "Guide" /TILE', '::: color #f00 /swatch', '::: swatches #f00 /colors'];
  for (const block of blocks) {
    for (const wrap of Object.values(WRAPPERS)) assertRendersInside(wrap, block);
  }
});
