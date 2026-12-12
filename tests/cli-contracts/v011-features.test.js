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
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return failures; },
};
