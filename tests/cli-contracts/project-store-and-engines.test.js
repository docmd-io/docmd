/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * ProjectStore, Multi-Engine & Asset Pipeline Contract Tests
 *
 * Covers:
 *   1. .docmd/ ProjectStore (state, progressive file ledger, isolated cache dirs)
 *   2. Unified top-level `cloud` schema normalization & plugin-ai integration
 *   3. Smart Zero-Config auto-router (numeric prefix display titles + preserved URLs,
 *      4-digit year preservation, order/nav_title/hidden/CRLF, auto-RTL)
 *   4. Multi-engine semantic parity across JS, Rust, and Python engines + ScopedEngine sandbox
 *   5. Universal plugin `triggers` + conditional asset pruning + smart post-copy minifier
 *   6. `docmd serve` Brotli/Gzip compression & immutable `?v=` cache headers
 *   7. Template-universal CWV contracts (ui + summer: no visibility:hidden, no dup git.js, defer)
 *
 * Run: `node tests/runner.js --only=project-store-and-engines`
 * --------------------------------------------------------------------
 */

import {
  setup,
  writeFile,
  build,
  readSite,
  runTestFile,
} from '../shared.js';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';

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
  name: 'ProjectStore, cloud schema, multi-engine parity, trigger pruning & serve compression',
  emoji: '⚡',
  run: async () => {
    const api = await import('../../packages/runtime/dist/index.js');
    const { normalizeConfig } = await import('../../packages/core/dist/utils/config-schema.js');
    const { buildAutoNav, parseNumericPrefix } = await import('../../packages/core/dist/utils/auto-router.js');
    const { createServeRouter } = await import('../../packages/core/dist/commands/serve.js');

    // PS-1: .docmd/ ProjectStore state, isolated cacheDir, and progressive diffFiles
    {
      const dir = setup('ps-project-store');
      const aPath = path.join(dir, 'docs/a.md');
      const bPath = path.join(dir, 'docs/b.md');
      writeFile(dir, 'docs/a.md', '# A\n');
      writeFile(dir, 'docs/b.md', '# B\n');

      const store = new api.ProjectStore(dir);
      assert(store.canPersist(), 'PS-1: ProjectStore canPersist() true in writable dir');
      store.writeState({ engine: 'rust', config: { origin: 'docmd-auto', file: 'docmd.config.json', sha256: 'abc', updatedAt: new Date().toISOString() } });
      assert(fs.existsSync(path.join(dir, '.docmd/state.json')), 'PS-1: .docmd/state.json written');
      assert(store.readState().config?.origin === 'docmd-auto', 'PS-1: ProjectStore reads docmd-auto origin');

      const cacheDir = store.getPluginCacheDir('@docmd/plugin-search');
      assert(cacheDir && cacheDir.endsWith(path.join('.docmd', 'cache', 'plugins', 'search')), 'PS-1: isolated plugin cacheDir created');

      const first = store.diffFiles([aPath, bPath]);
      assert(first.diff.added.length === 2 && first.diff.modified.length === 0, 'PS-1: first diff marks 2 added');
      store.commitFileLedger(first.nextLedger);

      const second = store.diffFiles([aPath, bPath]);
      assert(second.diff.unchanged.length === 2 && second.diff.added.length === 0, 'PS-1: unchanged files hit fast-path');

      writeFile(dir, 'docs/a.md', '# A updated\n');
      const third = store.diffFiles([aPath]);
      assert(third.diff.modified.includes('docs/a.md') && third.diff.removed.includes('docs/b.md'), 'PS-1: diff detects modified and removed files');
    }

    // PS-2: Unified top-level `cloud` schema + plugin-ai integration
    {
      const cfg = normalizeConfig({
        title: 'Cloud Test',
        cloud: { projectId: 'proj_abc123', assistant: true, search: { semantic: true } },
      });
      assert(cfg.cloud.projectId === 'proj_abc123', 'PS-2: cloud.projectId normalized');
      assert(cfg.cloud.assistant === true, 'PS-2: cloud.assistant normalized');
      assert(cfg.cloud.search && cfg.cloud.search.enabled === true && cfg.cloud.search.semantic === true, 'PS-2: cloud.search object normalized');
      assert(cfg.cloud.hosting === false, 'PS-2: unset cloud.hosting defaults to false');

      const aiPlugin = await import('../../packages/plugins/ai/dist/index.js');
      await aiPlugin.onConfigResolved(cfg);
      assert(cfg._aiConfig.projectId === 'proj_abc123', 'PS-2: plugin-ai reads top-level cloud.projectId');
      assert(cfg._aiConfig.endpoint === 'https://api.docmd.io/v1/ai/chat', 'PS-2: plugin-ai derives cloud relay endpoint from cloud.projectId');
    }

    // PS-3: Smart Zero-Config auto-router & auto-RTL
    {
      const p1 = parseNumericPrefix('01-getting-started');
      assert(p1.order === 1 && p1.displayBase === 'getting-started', 'PS-3: 01-getting-started strips numeric prefix for display');
      const pYear = parseNumericPrefix('2025-release-notes');
      assert(pYear.order === null && pYear.displayBase === '2025-release-notes', 'PS-3: 4-digit year preserved intact');
      const p404 = parseNumericPrefix('404');
      assert(p404.order === null && p404.displayBase === '404', 'PS-3: standalone number preserved');

      const dir = setup('ps-auto-nav');
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docs/02-setup.md', 'Body without heading\n');
      writeFile(dir, 'docs/01-intro.md', '---\r\nnav_title: "Quick Intro"\r\norder: 1\r\n---\r\n# Full Intro\r\n');
      writeFile(dir, 'docs/secret.md', '---\nhidden: true\n---\n# Hidden\n');
      writeFile(dir, 'docs/wip.md', '---\ndraft: true\n---\n# Draft\n');
      writeFile(dir, 'docs/2025-changelog.md', 'Release notes\n');

      const nav = buildAutoNav(path.join(dir, 'docs'));
      assert(nav[0].path === '/', 'PS-3: index.md stays first');
      assert(nav[1].title === 'Quick Intro' && nav[1].path === '/01-intro/', 'PS-3: nav_title + CRLF frontmatter + preserved /01-intro/ slug');
      assert(nav[2].title === 'Setup' && nav[2].path === '/02-setup/', 'PS-3: numeric prefix stripped from display title while /02-setup/ slug preserved');
      assert(nav.some((n) => n.title === '2025 Changelog' && n.path === '/2025-changelog/'), 'PS-3: 2025-changelog keeps year in title');
      assert(!nav.some((n) => n.path === '/secret/' || n.path === '/wip/'), 'PS-3: hidden and draft pages omitted from auto-nav');

      const rtlCfg = normalizeConfig({ title: 'RTL', i18n: { default: 'en', locales: [{ id: 'en' }, { id: 'ar' }] } });
      assert(rtlCfg.i18n.locales.find((l) => l.id === 'ar')?.dir === 'rtl', 'PS-3: Arabic locale auto-defaults to dir="rtl"');
    }

    // PS-4: Multi-engine semantic parity (JS, Rust, Python) & ScopedEngine sandbox
    {
      const sampleText = '# Heading One\n\nAlpha beta gamma delta epsilon.\n\n## Heading Two\n\nZeta eta theta iota kappa.\n';
      const sampleVecs = [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0.9, 0.1, 0, 0],
      ];
      const enginesToTest = ['js'];
      if (await api.isEngineAvailable('rust')) enginesToTest.push('rust');
      if (await api.isEngineAvailable('python')) enginesToTest.push('python');

      let baselineChunks = null;
      for (const name of enginesToTest) {
        const eng = await api.loadEngine(name);
        const chunks = await api.chunkText(eng, sampleText, 'guide.md', 64, 8);
        const batch = await api.chunkTextBatch(eng, [{ text: sampleText, file: 'guide.md' }], 64, 8);
        const quant = await api.quantizeVectors(eng, sampleVecs, 4);
        const cosine = await api.cosineSimilarity(eng, [1, 0, 0, 0], sampleVecs, 2);

        assert(chunks.length === 2 && chunks[0].heading === 'Heading One' && chunks[1].heading === 'Heading Two', `PS-4 (${name}): search:chunk produces expected heading chunks`);
        assert(batch.length === chunks.length, `PS-4 (${name}): search:chunkBatch matches search:chunk`);
        assert(quant.quantized.length === 3 && quant.quantized[0].length === 4, `PS-4 (${name}): search:quantize returns expected shape`);
        assert(cosine.length === 2 && cosine[0].index === 0 && cosine[1].index === 2, `PS-4 (${name}): search:cosine ranks top-2 accurately`);

        if (!baselineChunks) baselineChunks = chunks;
        else assert(chunks.map((c) => c.text).join('|') === baselineChunks.map((c) => c.text).join('|'), `PS-4 (${name}): chunk text matches JS baseline`);
      }

      // ScopedEngine sandbox checks
      const sandboxDir = setup('ps-sandbox');
      writeFile(sandboxDir, 'docs/ok.md', '# Safe\n');
      writeFile(sandboxDir, '.env', 'SECRET=12345\n');
      const outDir = path.join(sandboxDir, 'site');
      const cacheDir = path.join(sandboxDir, '.docmd/cache/plugins/test');
      fs.mkdirSync(outDir, { recursive: true });
      fs.mkdirSync(cacheDir, { recursive: true });

      const rawEng = await api.loadEngine('js');
      const scoped = api.createScopedEngine(rawEng, { projectRoot: sandboxDir, outputDir: outDir, cacheDir });

      const okRead = await scoped.run({ type: 'file:read', payload: { path: path.join(sandboxDir, 'docs/ok.md') } });
      assert(okRead.success && okRead.data.includes('# Safe'), 'PS-4: ScopedEngine allows reading project docs');

      const secretRead = await scoped.run({ type: 'file:read', payload: { path: path.join(sandboxDir, '.env') } });
      assert(!secretRead.success && /denied/i.test(secretRead.error || ''), 'PS-4: ScopedEngine denies reading .env secret file');

      const escapeRead = await scoped.run({ type: 'file:read', payload: { path: path.resolve(sandboxDir, '../outside.txt') } });
      assert(!escapeRead.success && /escapes/i.test(escapeRead.error || ''), 'PS-4: ScopedEngine blocks path traversal outside projectRoot');

      const badWrite = await scoped.run({ type: 'file:write', payload: { path: path.join(sandboxDir, 'docs/pwned.md'), content: 'x' } });
      assert(!badWrite.success && /escapes/i.test(badWrite.error || ''), 'PS-4: ScopedEngine blocks file:write outside outputDir/cacheDir');

      const okWrite = await scoped.run({ type: 'file:write', payload: { path: path.join(cacheDir, 'ok.json'), content: '{"ok":true}' } });
      assert(okWrite.success && fs.existsSync(path.join(cacheDir, 'ok.json')), 'PS-4: ScopedEngine permits file:write inside plugin cacheDir');

      await api.shutdownEngines();
    }

    // PS-5 & PS-7: Universal plugin.triggers pruning, smart minifier, and CWV on ui + summer
    {
      const proj = setup('ps-triggers-minify-cwv');
      writeFile(proj, 'docs/index.md', '# Hello World\n\nPlain page without mermaid or openapi.\n');
      writeFile(proj, 'plugins/trigger-demo/demo.js', 'window.triggerDemo = function() { console.log("unminified demo code"); };\n');
      writeFile(proj, 'plugins/trigger-demo/package.json', JSON.stringify({ name: 'trigger-demo', version: '1.0.0', type: 'module', main: 'index.js' }));
      writeFile(proj, 'plugins/trigger-demo/index.js', [
        "import path from 'node:path';",
        "import { fileURLToPath } from 'node:url';",
        "const here = path.dirname(fileURLToPath(import.meta.url));",
        "export const plugin = { name: 'trigger-demo', version: '1.0.0', capabilities: ['assets'], triggers: { pageHtmlMatches: 'data-trigger-demo' } };",
        "export function getAssets() { return [{ path: path.join(here, 'demo.js'), url: 'assets/js/trigger-demo.js', type: 'js', position: 'body' }]; }",
      ].join('\n'));
      writeFile(proj, 'docmd.config.json', JSON.stringify({
        title: 'PS CWV',
        src: './docs',
        out: './site',
        plugins: { './plugins/trigger-demo': {}, git: false },
        cloud: { assistant: true },
      }, null, 2));

      const res = build(proj);
      assert(res.ok, 'PS-5: build succeeds with trigger-demo plugin');
      assert(!fs.existsSync(path.join(proj, 'site/assets/js/trigger-demo.js')), 'PS-5: custom plugin.triggers asset pruned when 0 pages match');
      assert(!fs.existsSync(path.join(proj, 'site/assets/js/init-mermaid.js')), 'PS-5: init-mermaid.js pruned when 0 pages have mermaid');
      assert(!fs.existsSync(path.join(proj, 'site/assets/css/docmd-openapi.css')), 'PS-5: docmd-openapi.css pruned when 0 pages have openapi');

      // Check AI client bundle is minified (< 150 KB, no inline sourcemap)
      const aiBundle = path.join(proj, 'site/assets/js/docmd-ai.js');
      assert(fs.existsSync(aiBundle) && fs.statSync(aiBundle).size < 150 * 1024, 'PS-5: docmd-ai.js is compact & minified (< 150 KB)');

      const html = readSite(proj, 'index.html') || '';
      assert(!html.includes('visibility: hidden'), 'PS-7 (ui): no render-blocking html { visibility: hidden }');
      assert(!html.includes('docmd-git.js'), 'PS-7 (ui): no duplicate hardcoded docmd-git.js when plugins.git: false');
      assert(/<script[^>]+src="[^"]*docmd-main\.js[^"]*"[^>]*\bdefer\b/.test(html), 'PS-7 (ui): docmd-main.js has defer attribute');
      assert(html.indexOf('docmd-theme') < html.indexOf('docmd-main.css'), 'PS-7 (ui): themeInitScript runs before docmd-main.css');

      // Now add a page that matches plugin.triggers -> asset MUST be copied and minified!
      writeFile(proj, 'docs/triggered.md', '# Triggered\n\n<div data-trigger-demo="1">hi</div>\n');
      const res2 = build(proj);
      assert(res2.ok && fs.existsSync(path.join(proj, 'site/assets/js/trigger-demo.js')), 'PS-5: plugin.triggers asset copied once a page matches');

      // Also test Summer template CWV & smart minification of summer.css
      const summerProj = setup('ps-summer-cwv');
      writeFile(summerProj, 'docs/index.md', '# Summer\n');
      writeFile(summerProj, 'docmd.config.json', JSON.stringify({
        title: 'PS Summer',
        src: './docs',
        out: './site',
        theme: { template: 'summer' },
      }, null, 2));
      const sRes = build(summerProj);
      assert(sRes.ok, 'PS-7 (summer): build succeeds');
      const summerHtml = readSite(summerProj, 'index.html') || '';
      assert(summerHtml.includes('media="print" onload="this.media=\'all\'"'), 'PS-7 (summer): Google Fonts stylesheet is non-blocking');
      assert(/<script[^>]+src="[^"]*docmd-main\.js[^"]*"[^>]*\bdefer\b/.test(summerHtml), 'PS-7 (summer): docmd-main.js has defer attribute');
      const summerCssOut = path.join(summerProj, 'site/assets/template/summer.css');
      const summerCssSrc = path.resolve(process.cwd(), 'packages/templates/summer/assets/css/summer.css');
      const rawSummerSize = fs.existsSync(summerCssSrc) ? fs.statSync(summerCssSrc).size : 150 * 1024;
      assert(
        fs.existsSync(summerCssOut) &&
        fs.statSync(summerCssOut).size < rawSummerSize * 0.92 &&
        fs.statSync(summerCssOut).size < 140 * 1024,
        'PS-5: summer.css minified post-copy (consolidated all-in-one < 140 KB)'
      );
    }

    // PS-6: `docmd serve` Brotli/Gzip compression & immutable ?v= cache headers
    {
      const serveDir = setup('ps-serve-compress');
      const bigCss = Array.from({ length: 200 }, (_, i) => `.rule-${i} { color: #123456; background: #ffffff; padding: 12px; }`).join('\n');
      writeFile(serveDir, 'index.html', '<!doctype html><html><body>' + 'hello world '.repeat(200) + '</body></html>');
      writeFile(serveDir, 'assets/style.css', bigCss);

      const router = createServeRouter({ outputDir: () => serveDir, version: '0.10.3-beta.0' });
      const server = http.createServer((req, res) => { router(req, res); });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();

      const fetchRaw = (urlPath, headers = {}) => new Promise((resolve, reject) => {
        const req = http.get({ host: '127.0.0.1', port, path: urlPath, headers }, (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
        });
        req.on('error', reject);
      });

      try {
        const brRes = await fetchRaw('/assets/style.css?v=abc123', { 'Accept-Encoding': 'br, gzip' });
        assert(brRes.status === 200 && brRes.headers['content-encoding'] === 'br', 'PS-6: serve negotiates Brotli (br) compression');
        assert(String(brRes.headers['vary'] || '').toLowerCase().includes('accept-encoding'), 'PS-6: serve sets Vary: Accept-Encoding');
        assert(String(brRes.headers['cache-control'] || '').includes('immutable'), 'PS-6: serve sets immutable Cache-Control on ?v= assets');
        assert(zlib.brotliDecompressSync(brRes.body).toString('utf8') === bigCss, 'PS-6: Brotli payload decompresses losslessly');

        const gzRes = await fetchRaw('/assets/style.css?v=abc123', { 'Accept-Encoding': 'gzip' });
        assert(gzRes.status === 200 && gzRes.headers['content-encoding'] === 'gzip', 'PS-6: serve negotiates Gzip when br not accepted');
        assert(zlib.gunzipSync(gzRes.body).toString('utf8') === bigCss, 'PS-6: Gzip payload decompresses losslessly');

        const htmlRes = await fetchRaw('/index.html', { 'Accept-Encoding': 'gzip' });
        assert(htmlRes.headers['cache-control'] === 'no-cache', 'PS-6: HTML keeps Cache-Control: no-cache');
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    }
  },
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; },
};
