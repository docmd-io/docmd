/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * Page addresses built from file names in any script: the output folder,
 * the links, the navigation, the sitemap and the search index agree.
 *
 * Run: `node tests/runner.js --only=page-addresses`
 * --------------------------------------------------------------------
 */

import { setup, writeFile, runTestFile, DOCMD, readSite, siteExists } from '../shared.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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

function buildOutput(dir) {
  return execFileSync(process.execPath, [DOCMD, 'build'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

export const test = runTestFile({
  name: 'Page addresses from file names in any script',
  emoji: '🔤',
  run: async () => {
    const dir = setup('page-addresses-unicode');
    writeFile(dir, 'docmd.config.json', JSON.stringify({ title: 'T', url: 'https://example.com' }));
    writeFile(dir, 'docs/index.md', '# Home\n\n[a](गाइड-1.md) [b](%C3%9Cber%20uns.md) [c](<caf\u00e9.md>)\n');
    writeFile(dir, 'docs/गाइड-1.md', '# Guide\n');
    writeFile(dir, 'docs/लेख-1.md', '# Article\n');
    writeFile(dir, 'docs/Über uns.md', '# About\n');
    // Decomposed on disk, composed in the link above
    writeFile(dir, 'docs/cafe\u0301.md', '# Cafe\n');
    buildOutput(dir);

    const pages = ['गाइड-1', 'लेख-1', 'Über-uns', 'caf\u00e9'];
    const folders = fs.readdirSync(path.join(dir, 'site'));
    for (const page of pages) {
      assert(folders.includes(page) && siteExists(dir, `${page}/index.html`), `${page} has its own output folder`);
    }

    const home = readSite(dir, 'index.html');
    for (const href of ['गाइड-1/', 'Über-uns/', 'caf\u00e9/']) {
      assert(home.includes(`href="./${href}"`) || home.includes(`href="${href}"`), `the home page links to ${href}`);
    }

    const sitemap = readSite(dir, 'sitemap.xml');
    const search = fs.readdirSync(path.join(dir, 'site'), { recursive: true })
      .filter((f) => f.includes('search') && f.endsWith('.json'))
      .map((f) => fs.readFileSync(path.join(dir, 'site', f), 'utf8'))
      .join('');
    for (const page of pages) {
      assert(sitemap.includes(`<loc>https://example.com/${page}/</loc>`), `the sitemap lists ${page}/`);
      assert(search.includes(`${page}/`), `the search index points at ${page}/`);
    }

    const clash = setup('page-addresses-clash');
    writeFile(clash, 'docmd.config.json', JSON.stringify({ title: 'T' }));
    writeFile(clash, 'docs/index.md', '# Home\n');
    writeFile(clash, 'docs/my page.md', '# One\n');
    writeFile(clash, 'docs/my-page.md', '# Two\n');
    const warned = buildOutput(clash);
    assert(/get the same page address \(my-page\/index\.html\)/.test(warned) && warned.includes('my page.md') && warned.includes('my-page.md'),
      'the build names both files that share an address');
    assert(!buildOutput(dir).includes('same page address'), 'no warning when every page has its own address');
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; }
};
