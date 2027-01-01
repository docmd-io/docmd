/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * first-heading — the page title taken from the first `# H1`.
 *
 * Regression coverage for:
 *   - A `# comment` in fenced code used as the page title
 *
 * Run: `pnpm --filter @docmd/parser test`
 * --------------------------------------------------------------------
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor, findFirstH1, processContent } from '../dist/index.js';

const md = createMarkdownProcessor();
const title = (source) => processContent(source, md, {}).frontmatter.title;

test('a comment in a code sample before the H1 is not the title', () => {
  const page = 'Run this first:\n\n```bash\n# install dependencies\nnpm ci\n```\n\n# Getting started\n';
  assert.equal(title(page), 'Getting started');
});

test('a page whose only # lines are in code has no title', () => {
  assert.equal(title('## Usage\n\n```yaml\n# config.yml\nport: 80\n```\n'), undefined);
  assert.equal(title('~~~sh\n# one\n```\n# two\n~~~\n'), undefined);
});

test('a fence closes only with the same marker, at least as long', () => {
  assert.equal(findFirstH1('````md\n```\n# sample\n```\n````\n\n# Title\n'), 'Title');
  assert.equal(findFirstH1('```js\n# a\n``` js\n# b\n```\n# Title\n'), 'Title');
});

test('inline code at the start of a line does not open a fence', () => {
  assert.equal(findFirstH1('``` npm ci ``` installs it.\n\n# Title\n'), 'Title');
});

test('headings outside code are read as before', () => {
  assert.equal(title('# Title\r\n\r\ntext\r\n'), 'Title');
  assert.equal(title('intro\n\n#  Spaced  \n\n# Second\n'), 'Spaced');
  assert.equal(title('## Only H2\n'), undefined);
  assert.equal(title('---\ntitle: Set\n---\n# Title\n'), 'Set');
});
