/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * Plugin MDX contract:
 * 1. JSX components (<Callout>, <Card>, <Badge>, <Tabs>) compile to native docmd container HTML/CSS.
 * 2. MDX curly-brace expressions (math, string manipulation, multiline) evaluate accurately.
 *
 * Run: `node tests/runner.js --only=plugin-mdx`
 * --------------------------------------------------------------------
 */

import fs from 'node:fs';
import path from 'node:path';
import { setup, writeFile, build, runTestFile } from '../shared.js';

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (!condition) {
    failed++;
    failures.push(message);
    console.log(`    ❌ ${message}`);
  } else {
    passed++;
    console.log(`    ✅ ${message}`);
  }
}

export const test = runTestFile({
  name: 'Plugin MDX contracts (JSX container structures, expressions, zero-overhead)',
  emoji: '⚛️',
  run: async () => {
    // -------------------------------------------------------------------------
    // Scenario 1: JSX Callout and Card compile to native docmd container classes
    // -------------------------------------------------------------------------
    {
      const dir = setup('plugin-mdx-containers');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'MDX Test Site',
        plugins: {
          mdx: true
        }
      }));
      writeFile(dir, 'docs/index.md', `
# MDX Showcase

<Callout type="tip" title="Tip Callout" icon="rocket">
Here is callout body.
</Callout>

<Card title="Showcase Card" icon="sparkles" href="/guide/">
Here is card content.
</Card>

Domain: **{'DOCMD'.toLowerCase() + '.io'}**
Math: **{10 + 20}**
`);

      const res = build(dir);
      assert(res.ok, 'MDX build succeeds with JSX components and expressions');

      const indexPath = path.join(dir, 'site', 'index.html');
      assert(fs.existsSync(indexPath), 'site/index.html generated');

      if (fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, 'utf8');

        // Check Callout container classes
        assert(html.includes('docmd-container callout callout-tip'), 'Callout has docmd-container callout callout-tip classes');
        assert(html.includes('class="callout-title"'), 'Callout has callout-title element');
        assert(html.includes('Tip Callout'), 'Callout title text rendered');
        assert(html.includes('class="callout-content"'), 'Callout has callout-content element');

        // Check Card container classes
        assert(html.includes('class="docmd-container card"'), 'Card has docmd-container card classes');
        assert(html.includes('href="./guide/"') || html.includes('href="/guide/"'), 'Card href attribute preserved');
        assert(html.includes('class="card-title"'), 'Card has card-title element');
        assert(html.includes('Showcase Card'), 'Card title text rendered');
        assert(html.includes('class="card-content"'), 'Card has card-content element');

        // Check Expression evaluations
        assert(html.includes('Domain: <strong><a href="https://docmd.io">docmd.io</a></strong>'), 'String expression evaluates to docmd.io');
        assert(html.includes('Math: <strong>30</strong>'), 'Math expression evaluates to 30');
      }
    }

    // -------------------------------------------------------------------------
    // Scenario 2: Native .mdx files discovered by build, auto-nav, and link resolver (#323)
    // -------------------------------------------------------------------------
    {
      const dir = setup('plugin-mdx-files');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'MDX Files Site',
        plugins: {
          mdx: true
        }
      }));
      writeFile(dir, 'docs/index.mdx', `---
title: Home MDX
---

# Home MDX

- [Intro](guide/intro.mdx)
- [Spaced Page](guide/my%20page.mdx)

<Badge variant="success">MDX Ready</Badge>
`);
      writeFile(dir, 'docs/guide/intro.mdx', `---
title: Intro MDX
---

# Intro MDX

<Callout type="info" title="From MDX">
Rendered directly from a .mdx file.
</Callout>
`);
      writeFile(dir, 'docs/guide/my page.mdx', `---
title: Spaced MDX
---

# Spaced MDX

Slugified output works for .mdx files too.
`);

      const res = build(dir);
      assert(res.ok, '.mdx project builds cleanly');

      const homePath = path.join(dir, 'site', 'index.html');
      const introPath = path.join(dir, 'site', 'guide', 'intro', 'index.html');
      const spacedPath = path.join(dir, 'site', 'guide', 'my-page', 'index.html');

      assert(fs.existsSync(homePath), 'docs/index.mdx compiles to site/index.html');
      assert(fs.existsSync(introPath), 'docs/guide/intro.mdx compiles to site/guide/intro/index.html');
      assert(fs.existsSync(spacedPath), 'docs/guide/my page.mdx compiles to site/guide/my-page/index.html');

      if (fs.existsSync(homePath)) {
        const html = fs.readFileSync(homePath, 'utf8');
        assert(html.includes('MDX Ready'), 'JSX <Badge> renders inside index.mdx');
        assert(html.includes('href="guide/intro/"') || html.includes('href="./guide/intro/"') || html.includes('href="/guide/intro/"'), 'Link to guide/intro.mdx normalises to clean URL');
        assert(html.includes('href="guide/my-page/"') || html.includes('href="./guide/my-page/"') || html.includes('href="/guide/my-page/"'), 'Link to guide/my%20page.mdx normalises to slugified URL');
        assert(html.includes('Intro MDX'), 'Auto-nav discovers docs/guide/intro.mdx');
      }

      if (fs.existsSync(introPath)) {
        const html = fs.readFileSync(introPath, 'utf8');
        assert(html.includes('docmd-container callout callout-info'), 'JSX <Callout> renders inside guide/intro.mdx');
        assert(html.includes('From MDX'), 'Callout title renders inside guide/intro.mdx');
      }
    }

    // -------------------------------------------------------------------------
    // Scenario 3: JS function components in docmd.config.js survive loadConfig & WorkerPool (#323)
    // -------------------------------------------------------------------------
    {
      const dir = setup('plugin-mdx-custom-components');
      writeFile(dir, 'docmd.config.js', `export default {
  title: 'Custom MDX Components',
  plugins: {
    search: true,
    mdx: {
      components: {
        Foo: (props, children) => \`<div class="foo" data-label="\${props.label || ''}">\${children || ''}</div>\`
      }
    }
  }
};
`);
      writeFile(dir, 'docs/index.mdx', `---
title: Custom Components
---

# Custom Components

<Foo label="from-mdx">Rendered via config function</Foo>
`);
      writeFile(dir, 'docs/page.md', `---
title: Markdown Page
---

# Markdown Page

<Foo label="from-md">Also works in .md</Foo>
`);

      const res = build(dir);
      assert(res.ok, 'Build succeeds with JS function in plugins.mdx.components (no DataCloneError)');

      const indexPath = path.join(dir, 'site', 'index.html');
      const mdPath = path.join(dir, 'site', 'page', 'index.html');

      assert(fs.existsSync(indexPath), 'Custom component index.mdx compiled');
      assert(fs.existsSync(mdPath), 'Custom component page.md compiled');

      if (fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, 'utf8');
        assert(html.includes('<div class="foo" data-label="from-mdx">Rendered via config function</div>'), 'Custom JS function component rendered in index.mdx');
      }

      if (fs.existsSync(mdPath)) {
        const html = fs.readFileSync(mdPath, 'utf8');
        assert(html.includes('<div class="foo" data-label="from-md">Also works in .md</div>'), 'Custom JS function component rendered in page.md');
      }
    }
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; }
};
