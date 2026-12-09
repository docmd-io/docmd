/**
 * Pages are written to slugified paths ("my page.md" -> my-page/), so links
 * to them have to be slugified the same way.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveHref } from '../dist/index.js';

test('links to pages with spaces or other unsafe characters use the slugified path', () => {
  assert.equal(resolveHref('my%20page.md').href, 'my-page/');
  assert.equal(resolveHref('my page.md').href, 'my-page/');
  assert.equal(resolveHref('my%20page.mdx').href, 'my-page/');
  assert.equal(resolveHref('guide/intro.mdx').href, 'guide/intro/');
  assert.equal(resolveHref('../guide/my%20page.md#top').href, '../guide/my-page/#top');
  assert.equal(resolveHref('./c++-guide.md').href, './c-guide/');
  assert.equal(resolveHref('folder with space/index.md').href, 'folder-with-space/');
  assert.equal(resolveHref('folder with space/index.mdx').href, 'folder-with-space/');
});
