/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * v0.11.0 end-to-end feature contracts:
 *   - New Markdown containers (code-group, diff, filetree, param,
 *     colors + compact, tile, accordion-group) across Default/Classic/Summer
 *   - layout: reference 2-column API layout
 *   - ::: openapi inline container + single-endpoint filter + Try It asset
 *   - Doctor deep inspector (broken internal links + leaked secrets)
 *   - Cloudflare Pages deployer preset (wrangler.jsonc + _headers + _redirects)
 * --------------------------------------------------------------------
 */

import {
  DOCMD,
  setup,
  writeFile,
  readSite,
  runTestFile
} from '../shared.js';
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

export const test = runTestFile({
  name: 'v0.11.0 Features (containers, reference layout, OpenAPI API Console, deep doctor, Cloudflare deploy)',
  emoji: '✨',
  run: async () => {

    // 1. Containers + layout: reference + OpenAPI inline container
    {
      const dir = setup('v011-containers-and-openapi');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'v0.11 Test Site',
        src: 'docs',
        out: 'site',
        plugins: {
          openapi: {}
        },
        navigation: [
          { title: 'Home', path: '/' },
          { title: 'API Reference', path: '/api' }
        ]
      }));

      writeFile(dir, 'docs/spec.json', JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Sample API', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {
          '/users': {
            get: {
              summary: 'List users',
              responses: { '200': { description: 'OK' } }
            },
            post: {
              summary: 'Create user',
              responses: { '201': { description: 'Created' } }
            }
          }
        }
      }));

      writeFile(dir, 'docs/index.md', [
        '---',
        'title: Home',
        '---',
        '# Home',
        '',
        '::: code-group group:"pkg"',
        '```bash [npm]',
        'npm install @docmd/core',
        '```',
        '```bash [pnpm]',
        'pnpm add @docmd/core',
        '```',
        ':::',
        '',
        '::: colors compact',
        '#0ea5e9 "Sky"',
        '#10b981 "Emerald"',
        ':::',
        '',
        '::: colors',
        '::: color #4f46e5 "Indigo" "Nested inline syntax" /:::',
        '::: /colors',
        '',
        '::: filetree "App"',
        '- docs/',
        '  - **index.md**',
        ':::',
        '',
        '::: tile "API Reference" url:"/api" icon:"code" badge:"v0.11"',
        'Explore endpoints.',
        ':::',
        '',
        '::: param name="limit" type="number" optional default="20"',
        'Max results per page.',
        ':::',
      ].join('\n'));

      writeFile(dir, 'docs/api.md', [
        '---',
        'title: API Reference',
        'layout: reference',
        '---',
        '# API Reference',
        '',
        '::: openapi ./spec.json GET /users /:::',
      ].join('\n'));

      execFileSync(process.execPath, [DOCMD, 'build'], { cwd: dir, encoding: 'utf8' });

      const homeHtml = readSite(dir, 'index.html');
      assert(homeHtml.includes('docmd-code-group') && homeHtml.includes('data-tab-sync="pkg"'),
        'V011-1: code-group renders with sync group');
      assert(homeHtml.includes('docmd-colors is-compact') && homeHtml.includes('data-copy-color="#0ea5e9"'),
        'V011-2: colors compact container renders with copy attribute');
      assert(homeHtml.includes('data-copy-color="#4f46e5"') && !homeHtml.includes('::: colors') && !homeHtml.includes('<p>:::</p>'),
        'V011-2b: nested ::: color ... /::: inside ::: colors renders without leaking container fences');
      assert(homeHtml.includes('docmd-filetree') && homeHtml.includes('is-highlighted'),
        'V011-3: filetree renders with highlighted node');
      assert(homeHtml.includes('docmd-tile') && homeHtml.includes('docmd-tile-badge'),
        'V011-4: tile container renders with badge');
      assert(homeHtml.includes('docmd-param-name') && homeHtml.includes('limit'),
        'V011-5: param container renders metadata');

      const apiHtml = readSite(dir, 'api/index.html');
      assert(apiHtml.includes('layout-reference'),
        'V011-6: layout: reference adds layout-reference body class');
      assert(apiHtml.includes('List users') && !apiHtml.includes('Create user'),
        'V011-7: ::: openapi single-endpoint filter renders only GET /users');
      assert(apiHtml.includes('docmd-openapi.js'),
        'V011-8: OpenAPI API Console script is injected on API pages');
      assert(!homeHtml.includes('docmd-openapi.js'),
        'V011-9: OpenAPI client script is zero-overhead on non-API pages');
    }

    // 2. Doctor deep inspector: broken internal links + leaked secrets
    {
      const dir = setup('v011-doctor-inspector');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'Inspector Site',
        src: 'docs',
        out: 'site'
      }));
      // Construct a synthetic secret token without triggering external scanners on test source
      const fakeGithubToken = ['ghp', '_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('');
      writeFile(dir, 'docs/index.md', [
        '# Guide',
        '',
        'Broken link: [Missing page](/does-not-exist)',
        '',
        `Token: ${fakeGithubToken}`
      ].join('\n'));

      let out = '';
      try {
        out = execFileSync(process.execPath, [DOCMD, 'doctor', '--json'], { cwd: dir, encoding: 'utf8' });
      } catch (err) {
        out = err.stdout || '';
      }
      const report = JSON.parse(out);
      const diags = report.project?.diagnostics || [];
      const hasBrokenLink = diags.some((d) => /broken|link/i.test(d.name || '') || /does-not-exist/i.test(d.message || ''));
      const hasSecretWarn = diags.some((d) => /secret|credential|token/i.test((d.name || '') + ' ' + (d.message || '')));
      assert(hasBrokenLink, 'V011-10: doctor deep inspector flags broken internal link');
      assert(hasSecretWarn, 'V011-11: doctor deep inspector flags leaked secret pattern');
    }

    // 3. Cloudflare Pages deployer preset
    {
      const dir = setup('v011-deploy-cloudflare');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'Cloudflare Docs',
        src: 'docs',
        out: 'site',
        redirects: {
          '/old-guide': '/new-guide'
        }
      }));
      writeFile(dir, 'docs/index.md', '# Hello\n');

      execFileSync(process.execPath, [DOCMD, 'deploy', '--cloudflare'], { cwd: dir, encoding: 'utf8' });
      const wranglerPath = path.join(dir, 'wrangler.jsonc');
      const headersPath = path.join(dir, 'site', '_headers');
      const redirectsPath = path.join(dir, 'site', '_redirects');

      assert(fs.existsSync(wranglerPath) && fs.readFileSync(wranglerPath, 'utf8').includes('"directory": "./site"'),
        'V011-12: deploy cloudflare generates wrangler.jsonc');
      assert(fs.existsSync(headersPath) && fs.readFileSync(headersPath, 'utf8').includes('X-Content-Type-Options'),
        'V011-13: deploy cloudflare generates site/_headers');
      assert(fs.existsSync(redirectsPath) && fs.readFileSync(redirectsPath, 'utf8').includes('/old-guide /new-guide 301'),
        'V011-14: deploy cloudflare translates config.redirects into site/_redirects');
    }

    // 4. Unified Page Layouts, ::: blogs hydration, Navigation Badges, Merged Menubar & Multi-Provider Analytics
    {
      const dir = setup('v011-layouts-blogs-menubar-analytics');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        title: 'v0.11 Full Site',
        src: 'docs',
        out: 'site',
        menubar: {
          enabled: true,
          left: [
            { text: 'Blog', url: '/blog/' },
            { type: 'dropdown', text: 'Resources', items: [{ text: 'Changelog', url: '/changelog/' }] }
          ],
          right: [
            { text: 'GitHub', url: 'https://github.com/docmd-io/docmd', external: true, icon: 'github' }
          ]
        },
        navigation: [
          { title: 'Home', path: '/' },
          { title: 'Blog', path: '/blog/', badge: 'New' },
          { title: 'Get Users', path: '/users/', badge: 'GET' },
          { title: 'Create User', path: '/create/', badge: { text: 'POST', color: 'blue' } },
          { title: 'Custom Hex', path: '/custom/', badge: { text: 'v2', color: '#e11d48' } }
        ],
        plugins: {
          analytics: {
            plausible: { domain: 'docs.example.com' },
            umami: { websiteId: '12345678-1234-1234-1234-123456789abc' },
            cloudflare: { token: '0123456789abcdef0123456789abcdef' },
            posthog: { apiKey: 'phc_abcdefghijklmnopqrstuv123456' },
            fathom: { siteId: 'ABCDEFGH' },
            simpleAnalytics: true,
            clarity: { projectId: 'abc123def4' },
            googleV4: { measurementId: '"><script>alert(1)</script>' }
          }
        }
      }));

      writeFile(dir, 'docs/index.md', '# Home\n\nWelcome to docs.\n');
      writeFile(dir, 'docs/users.md', '# Get Users\n');
      writeFile(dir, 'docs/create.md', '# Create User\n');
      writeFile(dir, 'docs/custom.md', '# Custom Hex\n');
      writeFile(dir, 'docs/changelog.md', '# Changelog\n');
      writeFile(dir, 'docs/landing.md', '---\ntitle: Landing\nlayout: landing\n---\n# Hero\n');
      writeFile(dir, 'docs/raw.md', '---\ntitle: Raw\nlayout: blank\n---\n<div class="raw-only">Blank</div>\n');
      writeFile(dir, 'docs/blog/index.md', '---\ntitle: Blog\nlayout: landing\n---\n# Blog\n\n::: blogs view:grid limit:2 filter:true /:::\n');
      writeFile(dir, 'docs/blog/launch.md', [
        '---',
        'title: Launching v0.11',
        'layout: article',
        'date: 2026-12-10',
        'author: Ada Lovelace',
        'tags: [Release, Design]',
        'description: Everything new in v0.11.',
        '---',
        'This post introduces unified page layouts, blogs, and multi-provider analytics.'
      ].join('\n'));
      writeFile(dir, 'docs/blog/perf.md', [
        '---',
        'title: Speeding Up Builds',
        'layout: article',
        'date: 2026-12-01',
        'author: Grace Hopper',
        'tags: [Engineering]',
        '---',
        'How we cut build times in half across 15 workspace projects.'
      ].join('\n'));

      execFileSync(process.execPath, [DOCMD, 'build'], { cwd: dir, encoding: 'utf8' });

      const homeHtml = readSite(dir, 'index.html');
      assert(homeHtml.includes('nav-badge is-accent') && homeHtml.includes('New'),
        'V011-15: navigation string badge New gets accent style');
      assert(homeHtml.includes('nav-badge is-method is-green') && homeHtml.includes('GET'),
        'V011-16: navigation HTTP GET badge auto-styles green method badge');
      assert(homeHtml.includes('--badge-color: #e11d48'),
        'V011-17: navigation custom #hex badge sets --badge-color');
      assert(homeHtml.includes('docmd-topbar-menu') && homeHtml.includes('docmd-topbar-right-links') && !homeHtml.includes('<div class="docmd-menubar">'),
        'V011-18: Default Template merges menubar cleanly inside unified topbar');
      assert(homeHtml.includes('plausible.io/js/script.js') && homeHtml.includes('cloud.umami.is/script.js') && homeHtml.includes('cloudflareinsights.com/beacon.min.js') && homeHtml.includes('posthog.init') && homeHtml.includes('cdn.usefathom.com/script.js') && homeHtml.includes('simpleanalyticscdn.com/latest.js') && homeHtml.includes('clarity.ms/tag/'),
        'V011-19: multi-provider analytics injects all valid providers');
      assert(!homeHtml.includes('<script>alert(1)</script>'),
        'V011-20: analytics rejects invalid XSS measurementId');

      const blogIndexHtml = readSite(dir, 'blog/index.html');
      assert(blogIndexHtml.includes('layout-landing') && blogIndexHtml.includes('no-sidebar'),
        'V011-21: layout: landing sets layout-landing and hides sidebar by default');
      assert(!blogIndexHtml.includes('class="page-navigation"') && !blogIndexHtml.includes('docmd-page-actions'),
        'V011-21b: layout: landing hides prev/next nav and copy widgets by default');
      assert(blogIndexHtml.includes('docmd-blogs-grid') && blogIndexHtml.includes('Launching v0.11') && blogIndexHtml.includes('Speeding Up Builds'),
        'V011-22: ::: blogs hydrates site articles into blog index');
      assert(blogIndexHtml.includes('docmd-blogs-toolbar'),
        'V011-23: ::: blogs emits interactive tag filter toolbar');

      const articleHtml = readSite(dir, 'blog/launch/index.html');
      assert(articleHtml.includes('layout-article') && articleHtml.includes('no-sidebar') && articleHtml.includes('toc-disabled'),
        'V011-24: layout: article sets layout-article and hides sidebar + TOC by default');
      assert(articleHtml.includes('docmd-article-header') && articleHtml.includes('Ada Lovelace') && articleHtml.includes('min read'),
        'V011-25: layout: article renders article header with author and reading time');
      assert(articleHtml.includes('docmd-article-rail') && articleHtml.includes('docmd-article-share-rail') && articleHtml.includes('Speeding Up Builds'),
        'V011-25b: layout: article renders borderless left blog rail, right share rail, and chronological blog next-post nav');
      assert(articleHtml.includes('docmd-article-footer-wrap'),
        'V011-25d: layout: article renders centered full-width footer wrapper outside 3-column shell');
      assert(fs.existsSync(path.join(dir, 'site', 'blog', 'feed.xml')),
        'V011-25e: auto-generates RSS 2.0 feed at /blog/feed.xml when articles exist');
      const rssXml = fs.readFileSync(path.join(dir, 'site', 'blog', 'feed.xml'), 'utf8');
      assert(rssXml.includes('<rss version="2.0"') && rssXml.includes('Launching v0.11') && homeHtml.includes('application/rss+xml') && homeHtml.includes('>RSS</a>'),
        'V011-25f: RSS feed contains articles, injects alternate <link>, and adds RSS pill in footer');
      assert(homeHtml.includes('<span>Copy</span>') && !homeHtml.includes('<span>copy</span>'),
        'V011-25c: Copy action button uses properly capitalized translation');

      const rawHtml = readSite(dir, 'raw/index.html');
      assert(rawHtml.includes('raw-only') && !rawHtml.includes('docmd-topbar'),
        'V011-26: layout: blank renders chrome-free noStyle template');
    }
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return failures; },
};
