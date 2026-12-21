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

  const labelFirstHtml = render(`
::: colors
::: color "Indigo Accent" #4f46e5
::: color "Emerald" #10b981 :::
"Amber" #f59e0b "Warning tone"
::: /colors
`);
  assert.ok(labelFirstHtml.includes('docmd-colors'));
  assert.ok(labelFirstHtml.includes('data-copy-color="#4f46e5"'));
  assert.ok(labelFirstHtml.includes('Indigo Accent'));
  assert.ok(labelFirstHtml.includes('data-copy-color="#10b981"'));
  assert.ok(labelFirstHtml.includes('data-copy-color="#f59e0b"'));
  assert.ok(labelFirstHtml.includes('Warning tone'));
  assert.ok(!labelFirstHtml.includes('::: colors'));

  const bareSingleHtml = render(`::: color "Rose" #f43f5e`);
  assert.ok(bareSingleHtml.includes('docmd-colors'));
  assert.ok(bareSingleHtml.includes('data-copy-color="#f43f5e"'));
  assert.ok(bareSingleHtml.includes('Rose'));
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

test('blogs: emits placeholder and hydrates grid, list, tag filters, pagination, and XSS safety', async () => {
  const { hydrateBlogsPlaceholders } = await import('../dist/index.js');
  const rawHtml = render(`::: blogs view:grid limit:2 cols:3 filter:true /:::`);
  assert.ok(rawHtml.includes('docmd-blogs-placeholder'));

  const sampleArticles = [
    { title: 'First Post', path: '/blog/first', date: '2026-10-01', dateTs: Date.parse('2026-10-01'), author: 'Ada', tags: ['Release', 'Design'], excerpt: 'Intro post', readingTime: 3 },
    { title: 'Second Post', path: '/blog/second', date: '2026-11-01', dateTs: Date.parse('2026-11-01'), author: 'Grace', tags: ['Engineering'], excerpt: 'Deep dive', readingTime: 5, cover: '/img/cover.png' },
    { title: 'Third Post', path: '/blog/third', date: '2026-12-01', dateTs: Date.parse('2026-12-01'), author: 'Linus', tags: ['Release'], excerpt: 'Latest update', readingTime: 4, cover: 'javascript:alert(1)' },
  ];

  const hydrated = hydrateBlogsPlaceholders(rawHtml, sampleArticles, (p) => p);
  assert.ok(hydrated.includes('docmd-blogs-grid cols-3'));
  assert.ok(hydrated.includes('docmd-blogs-toolbar'), 'renders interactive tag filter chips');
  assert.ok(hydrated.includes('docmd-blogs-pagination'), 'renders pagination when articles exceed limit');
  assert.ok(hydrated.indexOf('Third Post') < hydrated.indexOf('Second Post'), 'sorts newest first');
  assert.ok(!hydrated.includes('javascript:alert(1)'), 'blocks unsafe cover URL');

  const listRaw = render(`::: articles view:list tags:"Release" /:::`);
  const listHydrated = hydrateBlogsPlaceholders(listRaw, sampleArticles, (p) => p);
  assert.ok(listHydrated.includes('docmd-blogs-list'));
  assert.ok(listHydrated.includes('First Post') && listHydrated.includes('Third Post'));
  assert.ok(!listHydrated.includes('Second Post'), 'filters by tags option');
});

test('icon: renders inline and block icons with color, size, links, and XSS safety', () => {
  const inlineHtml = render(`Status: ::: icon check-circle color:success /::: Ready and ::: icon alert-triangle color:#f59e0b size:lg /::: Caution and ::: icon heart color:crimson /:::`);
  assert.ok(inlineHtml.includes('docmd-inline-icon'), 'renders inline icon wrapper');
  assert.ok(inlineHtml.includes('icon-check-circle'), 'renders lucide check-circle icon');
  assert.ok(inlineHtml.includes('color: #10b981'), 'resolves semantic success color');
  assert.ok(inlineHtml.includes('icon-alert-triangle'), 'renders second inline icon on same line');
  assert.ok(inlineHtml.includes('color: #f59e0b'), 'resolves hex color');
  assert.ok(inlineHtml.includes('color: crimson'), 'resolves CSS named color');
  assert.ok(inlineHtml.includes('font-size: 1.25em'), 'resolves lg size preset');
  assert.ok(!inlineHtml.includes(':::'), 'no stray container colons remain');
  assert.ok(!inlineHtml.includes('/:::'), 'no stray self-closing slash colons remain');

  const tableHtml = render(`| Feature | Status |\n| :--- | :---: |\n| Fast | ::: icon check color:success /::: Yes |\n| Legacy | ::: icon x color:danger /::: No |`);
  assert.ok(tableHtml.includes('icon-check') && tableHtml.includes('Yes'));
  assert.ok(tableHtml.includes('icon-x') && tableHtml.includes('No'));

  const linkedHtml = render(`::: icon github url:external:https://github.com/docmd-io/docmd title:"GitHub" /:::`);
  assert.ok(linkedHtml.includes('docmd-inline-icon-link'));
  assert.ok(linkedHtml.includes('href="https://github.com/docmd-io/docmd"'));
  assert.ok(linkedHtml.includes('target="_blank"'));
  assert.ok(linkedHtml.includes('aria-label="GitHub"'));

  const unsafeHtml = render(`::: icon rocket color:"red;background:url(javascript:alert(1))" url:"javascript:alert(1)" /:::`);
  assert.ok(!unsafeHtml.includes('javascript:alert'), 'blocks unsafe javascript URL and color');
  assert.ok(!unsafeHtml.includes('background:url'), 'rejects injected CSS color');

  const slashTagHtml = render(`Release ::: tag "Beta" color:#f59e0b /::: and ::: button "Docs" /docs color:royalblue /:::`);
  assert.ok(slashTagHtml.includes('docmd-tag') && slashTagHtml.includes('#f59e0b'));
  assert.ok(slashTagHtml.includes('docmd-button') && slashTagHtml.includes('royalblue'));
  assert.ok(!slashTagHtml.includes('/:::'));
});
