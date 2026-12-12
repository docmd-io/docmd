import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMarkdownProcessor, processContent } from '../dist/index.js';

function render(mdSource, env = {}) {
  const md = createMarkdownProcessor({});
  const result = processContent(mdSource, md, {}, env);
  assert.ok(result, 'processContent returned null');
  return result.htmlContent;
}

test('code-group: renders language-agnostic synced tabs from fenced code blocks', () => {
  const html = render(`
::: code-group group:"pkg"
\`\`\`bash [npm]
npm install @docmd/core
\`\`\`
\`\`\`bash [pnpm]
pnpm add @docmd/core
\`\`\`
\`\`\`python
print("hello")
\`\`\`
:::
`);
  assert.ok(html.includes('docmd-code-group'));
  assert.ok(html.includes('data-tab-sync="pkg"'));
  assert.ok(html.includes('data-tab-label="npm"'));
  assert.ok(html.includes('data-tab-label="pnpm"'));
  assert.ok(html.includes('data-tab-label="python"'));
  assert.ok(html.includes('<span>Python</span>'));
});

test('tabs: supports opt-in sync group without breaking default tabs', () => {
  const synced = render(`
::: tabs sync:"sdk"
::: tab "Rust"
Rust body
:::
::: tab "Go"
Go body
:::
:::
`);
  assert.ok(synced.includes('data-tab-sync="sdk"'));
  assert.ok(synced.includes('data-tab-label="rust"'));
  assert.ok(synced.includes('data-tab-label="go"'));

  const plain = render(`
::: tabs
::: tab "One"
Body one
:::
:::
`);
  assert.ok(plain.includes('docmd-tabs'));
  assert.ok(!plain.includes('data-tab-sync='));
});

test('diff: computes unified and split diff from two fenced blocks', () => {
  const html = render(`
::: diff title="docmd.config.js"
\`\`\`js [Old]
const a = 1;
const b = 2;
\`\`\`
\`\`\`js [New]
const a = 1;
const b = 3;
const c = 4;
\`\`\`
:::
`);
  assert.ok(html.includes('docmd-diff'));
  assert.ok(html.includes('docmd.config.js'));
  assert.ok(html.includes('+2'));
  assert.ok(html.includes('-1'));
  assert.ok(html.includes('docmd-diff-unified'));
  assert.ok(html.includes('docmd-diff-split'));
  assert.ok(html.includes('is-remove'));
  assert.ok(html.includes('is-add'));
});

test('diff: blocks path traversal and secret files', () => {
  const traversal = render(`::: diff before="../../../../etc/passwd" after="../../../../etc/hosts" /:::`);
  assert.ok(!traversal.includes('root:'));
  assert.ok(traversal.includes('could not be resolved safely'));

  const secret = render(`::: diff before="package.json" after=".env" /:::`);
  assert.ok(secret.includes('could not be resolved safely'));
});

test('filetree: renders nested folders, highlights, comments, and ellipsis', () => {
  const html = render(`
::: filetree "Workspace"
- docs/ # Root docs
  - **index.md** # Home page
  - guide/
    - intro.md
  - ... # More files
- docmd.config.json
:::
`);
  assert.ok(html.includes('docmd-filetree'));
  assert.ok(html.includes('Workspace'));
  assert.ok(html.includes('is-dir'));
  assert.ok(html.includes('is-highlighted'));
  assert.ok(html.includes('Home page'));
  assert.ok(html.includes('is-placeholder'));
});

test('param: renders metadata badges, nested params, and escapes attributes', () => {
  const html = render(`
::: param name="apiKey" type="string" required in="header" default="env.KEY"
Pass your key here.

::: param name="prefix" type="string" optional
Optional prefix.
:::
:::
`);
  assert.ok(html.includes('docmd-param-name'));
  assert.ok(html.includes('apiKey'));
  assert.ok(html.includes('is-required'));
  assert.ok(html.includes('docmd-param-in'));
  assert.ok(html.includes('env.KEY'));
  assert.ok(html.includes('prefix'));
  assert.ok(html.includes('is-optional'));

  const xss = render(`::: param name="<script>alert(1)</script>" type="\\"onclick=alert(1)"\nBody\n:::`);
  assert.ok(!xss.includes('<script>alert(1)</script>'));
});

test('accordion & accordion-group: alias works and supports exclusive mode', () => {
  const html = render(`
::: accordion-group exclusive
::: accordion open "First Question"
Answer one.
:::
::: accordion "Second Question"
Answer two.
:::
:::
`);
  assert.ok(html.includes('docmd-accordion-group'));
  assert.ok(html.includes('data-accordion-exclusive="true"'));
  assert.ok(html.includes('First Question'));
  assert.ok(html.includes('Second Question'));
  assert.ok(html.includes('<details class="docmd-container collapsible" open>'));
});

test('colors: renders palette cards, compact pills, single-line color, swatch alias, and rejects unsafe colors', () => {
  const html = render(`
::: colors
#0369a1 "Ocean Primary" "Primary actions"
#f8fafc "Light Surface"
javascript:alert(1) "Bad"
:::
`);
  assert.ok(html.includes('docmd-colors'));
  assert.ok(html.includes('data-copy-color="#0369a1"'));
  assert.ok(html.includes('rgb(3, 105, 161)'));
  assert.ok(html.includes('tone-light'));
  assert.ok(html.includes('tone-dark'));
  assert.ok(!html.includes('javascript:alert(1)'));

  const compactHtml = render(`
::: colors compact
#0ea5e9 "Sky"
#10b981 "Emerald"
:::
`);
  assert.ok(compactHtml.includes('docmd-colors is-compact'));
  assert.ok(compactHtml.includes('data-copy-color="#0ea5e9"'));

  const inlineHtml = render(`::: color #6366f1 "Indigo" /:::`);
  assert.ok(inlineHtml.includes('docmd-colors'));
  assert.ok(inlineHtml.includes('data-copy-color="#6366f1"'));
  assert.ok(!inlineHtml.includes('<p>:::</p>'), 'single-line color must not spill stray ::: at EOF');

  const aliasHtml = render(`
::: swatch
#14b8a6 "Teal"
:::
`);
  assert.ok(aliasHtml.includes('docmd-colors'));
  assert.ok(aliasHtml.includes('data-copy-color="#14b8a6"'));
});

test('icons: github brand fallback renders clean SVG even under lucide v1', async () => {
  const { renderIcon } = await import('../dist/utils/icon-renderer.js');
  const svg = renderIcon('github');
  assert.ok(svg.includes('<svg') && svg.includes('icon-github'));
});

test('tile: renders icon/image tiles, links safely, and blocks javascript: URLs', () => {
  const html = render(`
::: tile "Getting Started" url:"/guide/intro" icon:"rocket" badge:"New"
Build docs fast.
:::
`);
  assert.ok(html.includes('docmd-tile'));
  assert.ok(html.includes('has-link'));
  assert.ok(html.includes('Getting Started'));
  assert.ok(html.includes('docmd-tile-badge'));
  assert.ok(html.includes('New'));

  const bad = render(`
::: tile "Bad" url:"javascript:alert(1)" image:"javascript:alert(2)"
No XSS.
:::
`);
  assert.ok(!bad.includes('javascript:alert'));
});
