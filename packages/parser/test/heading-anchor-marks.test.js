/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * Heading and changelog anchors keep combining marks (Indic vowel signs,
 * Arabic harakat, ...), which are part of the word.
 *
 * Run: `pnpm --filter @docmd/parser test`
 * --------------------------------------------------------------------
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor } from '../dist/index.js';

const ids = (source) => [...createMarkdownProcessor().render(source).matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);

test('heading anchors keep combining marks', () => {
  assert.deepEqual(
    ids('# परिचय\n\n## বাংলা গাইড\n\n## مَرْحَبًا\n\n## র\u200D্যাব'),
    ['परिचय', 'परिचय-বাংলা-গাইড', 'परिचय-مَرْحَبًا', 'परिचय-র্যাব']
  );
});

test('the invisible selector left by a removed emoji is not part of the anchor', () => {
  assert.deepEqual(ids('# ⚠️ Warnings\n\n## Love ❤️ it\n\n## Step 1️⃣'), ['warnings', 'warnings-love-it', 'warnings-step-1']);
});

test('changelog entry anchors keep combining marks', () => {
  const html = createMarkdownProcessor().render('::: changelog\n== जनवरी\nनया\n:::\n');
  assert.match(html, / id="changelog-जनवरी"/);
});
