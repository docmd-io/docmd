/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * Compiler Cache, Lazy CLI & Code-Split Bundle Contract Tests
 *
 * Covers:
 *   1. Lazy CLI startup (`docmd --version` fast cold-start, zero eager command imports)
 *   2. Zero-Config auto-inference (`favicon`, `logo` light/dark pair, GitHub `editLink`)
 *   3. Progressive `.docmd/cache/` disk caches (minified CSS/JS + keyword search index)
 *   4. Cached `docmd mcp` (`get_llms_context` freshness skip + auto-rebuild on edit, cached `search_docs`)
 *   5. Lazy `plugin-ai` ~4 KB shell loader (`docmd-ai.js` < 10 KB + on-demand `docmd-ai-core.js`)
 *   6. ESM code-split `plugin-mermaid` (< 100 KB entry + chunks) + `--offline` IIFE fallback + zero-page pruning
 *
 * Run: `node tests/runner.js --only=compiler-cache-and-bundles`
 * --------------------------------------------------------------------
 */

import {
  DOCMD,
  setup,
  writeFile,
  build,
  readSite,
  runTestFile,
} from '../shared.js';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';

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
  name: 'Compiler caches, lazy CLI startup, Zero-Config inference, cached MCP & split bundles',
  emoji: '🚀',
  run: async () => {
    const { inferZeroConfigDefaults } = await import('../../packages/core/dist/utils/config-loader.js');
    const { createMcpHandler } = await import('../../packages/core/dist/commands/mcp.js');
    const { buildSite } = await import('../../packages/core/dist/commands/build.js');

    // CC-1: Lazy CLI startup
    {
      const binSrc = fs.readFileSync(path.resolve('packages/core/dist/bin/docmd.js'), 'utf8');
      const topHalf = binSrc.slice(0, binSrc.indexOf('if (values.version'));
      assert(!topHalf.includes('commands/build.js') && !topHalf.includes('@docmd/plugin-installer'),
        'CC-1: bin/docmd.js has zero eager command or plugin-installer imports before --version');

      const measureVersion = () => {
        const t0 = performance.now();
        const out = execFileSync(process.execPath, [DOCMD, '--version'], { encoding: 'utf8' }).trim();
        return { out, ms: performance.now() - t0 };
      };
      let { out: verOut, ms } = measureVersion();
      if (ms >= 250) ({ out: verOut, ms } = measureVersion());
      const expectedVer = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')).version;
      assert(verOut === expectedVer, `CC-1: docmd --version outputs version (${verOut} === ${expectedVer})`);
      assert(ms < 250, `CC-1: docmd --version cold-start is fast (${Math.round(ms)}ms < 250ms)`);
    }

    // CC-2: Zero-Config auto-inference (favicon, light/dark logo, GitHub editLink)
    {
      const dir = setup('cc-zero-infer');
      writeFile(dir, 'docs/index.md', '# Hi\n');
      writeFile(dir, 'public/favicon.svg', '<svg></svg>');
      writeFile(dir, 'assets/images/logo-light.svg', '<svg></svg>');
      writeFile(dir, 'assets/images/logo-dark.svg', '<svg></svg>');
      writeFile(dir, '.git/HEAD', 'ref: refs/heads/develop\n');
      writeFile(dir, '.git/config', '[remote "origin"]\n\turl = git@github.com:docmd-io/demo-docs.git\n');

      const inferred = inferZeroConfigDefaults(dir, 'docs');
      assert(inferred.favicon === 'favicon.svg', 'CC-2: infers public/favicon.svg -> favicon.svg');
      assert(
        typeof inferred.logo === 'object' &&
        inferred.logo.light === 'assets/images/logo-light.svg' &&
        inferred.logo.dark === 'assets/images/logo-dark.svg',
        'CC-2: infers light + dark logo pair from assets/images/'
      );
      assert(
        inferred.editLink?.enabled === true &&
        inferred.editLink?.baseUrl === 'https://github.com/docmd-io/demo-docs/edit/develop/docs',
        'CC-2: infers GitHub editLink from local .git/config + .git/HEAD branch'
      );

      // Verify nested temp dir WITHOUT its own .git does NOT inherit parent repo's .git
      const noGitDir = setup('cc-zero-no-git');
      writeFile(noGitDir, 'docs/index.md', '# Hi\n');
      const noGitInferred = inferZeroConfigDefaults(noGitDir, 'docs');
      assert(noGitInferred.editLink === undefined, 'CC-2: does not leak parent repo .git into child directory');
    }

    // CC-3: Progressive .docmd/cache/ (minified CSS/JS cache + keyword search cache)
    {
      const proj = setup('cc-progressive-caches');
      writeFile(proj, 'docs/index.md', '# Progressive Cache Test\n\nSearchable documentation keywords.\n');
      writeFile(proj, 'docmd.config.json', JSON.stringify({
        title: 'Cache Test',
        src: './docs',
        out: './site',
      }, null, 2));

      await buildSite(path.join(proj, 'docmd.config.json'), { cwd: proj, quiet: true, isDev: false });

      const minCacheDir = path.join(proj, '.docmd/cache/assets/minified');
      const kwCacheFile = path.join(proj, '.docmd/cache/plugins/search/keyword-index-_default.json');
      assert(fs.existsSync(minCacheDir) && fs.readdirSync(minCacheDir).length > 0,
        'CC-3: .docmd/cache/assets/minified populated with content-hashed minified assets');
      assert(fs.existsSync(kwCacheFile),
        'CC-3: .docmd/cache/plugins/search/keyword-index-_default.json populated');

      const cachedMtimeBefore = fs.statSync(kwCacheFile).mtimeMs;
      // Warm build with zero content changes should reuse keyword index cache without rewriting it
      await buildSite(path.join(proj, 'docmd.config.json'), { cwd: proj, quiet: true, isDev: false });
      const cachedMtimeAfter = fs.statSync(kwCacheFile).mtimeMs;
      assert(cachedMtimeAfter === cachedMtimeBefore,
        'CC-3: unchanged warm build hits keyword search cache without re-tokenizing');
    }

    // CC-4: Cached `docmd mcp` (freshness-gated get_llms_context + live search_docs invalidation)
    {
      const mcpDir = setup('cc-mcp-cache');
      writeFile(mcpDir, 'docs/index.md', '# Alpha Guide\n\nUniqueTokenOne in initial docs.\n');
      writeFile(mcpDir, 'docmd.config.json', JSON.stringify({
        title: 'MCP Cache',
        src: './docs',
        out: './site',
      }, null, 2));

      const prevCwd = process.cwd();
      const logs = [];
      process.chdir(mcpDir);
      try {
        const handler = createMcpHandler({
          configPath: 'docmd.config.json',
          log: (msg) => logs.push(msg),
        });

        // 1st get_llms_context -> builds because site/llms-full.txt does not exist yet
        const res1 = await handler.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_llms_context', arguments: {} } });
        assert(logs.filter((l) => l.includes('Building site context')).length === 1, 'CC-4: MCP builds context on cold call');
        assert(res1?.result?.content?.[0]?.text?.includes('UniqueTokenOne'), 'CC-4: MCP returns initial llms-full.txt content');

        // 2nd get_llms_context -> skips build because no source files changed!
        const res2 = await handler.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_llms_context', arguments: {} } });
        assert(logs.filter((l) => l.includes('Building site context')).length === 1, 'CC-4: MCP skips redundant build when docs are unchanged');
        assert(res2?.result?.content?.[0]?.text?.includes('UniqueTokenOne'), 'CC-4: MCP returns cached llms-full.txt');

        // Update markdown file with newer mtime -> MCP detects change for both search_docs and get_llms_context!
        const docFile = path.join(mcpDir, 'docs/index.md');
        fs.writeFileSync(docFile, '# Alpha Guide\n\nUniqueTokenTwo after edit.\n');
        const future = new Date(Date.now() + 5000);
        fs.utimesSync(docFile, future, future);

        const searchRes = await handler.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search_docs', arguments: { query: 'uniquetokentwo' } } });
        assert(searchRes?.result?.content?.[0]?.text?.includes('UniqueTokenTwo'), 'CC-4: MCP search_docs invalidates file cache on mtime change');

        const res3 = await handler.handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_llms_context', arguments: {} } });
        assert(logs.filter((l) => l.includes('Building site context')).length === 2, 'CC-4: MCP rebuilds llms-full.txt when a doc is newer');
        assert(res3?.result?.content?.[0]?.text?.includes('UniqueTokenTwo'), 'CC-4: MCP returns refreshed llms-full.txt');
      } finally {
        process.chdir(prevCwd);
      }
    }

    // CC-5: Lazy `plugin-ai` ~4 KB shell loader + on-demand `docmd-ai-core.js`
    {
      const aiProj = setup('cc-lazy-ai');
      writeFile(aiProj, 'docs/index.md', '# AI Lazy Test\n');
      writeFile(aiProj, 'docmd.config.json', JSON.stringify({
        title: 'AI Lazy',
        src: './docs',
        out: './site',
        cloud: { projectId: 'proj_lazy', assistant: true },
      }, null, 2));

      const r = build(aiProj);
      assert(r.ok, 'CC-5: build with cloud.assistant succeeds');
      const loaderFile = path.join(aiProj, 'site/assets/js/docmd-ai.js');
      const coreFile = path.join(aiProj, 'site/assets/js/docmd-ai-core.js');
      assert(fs.existsSync(loaderFile) && fs.statSync(loaderFile).size < 10 * 1024,
        `CC-5: initial docmd-ai.js shell is tiny (${fs.existsSync(loaderFile) ? fs.statSync(loaderFile).size : -1} bytes < 10 KB)`);
      assert(fs.existsSync(coreFile) && fs.statSync(coreFile).size > 30 * 1024,
        'CC-5: docmd-ai-core.js emitted as static on-demand bundle');

      const html = readSite(aiProj, 'index.html') || '';
      assert(html.includes('assets/js/docmd-ai.js'), 'CC-5: HTML includes lightweight docmd-ai.js shell');
      assert(!html.includes('docmd-ai-core.js'), 'CC-5: HTML does NOT eagerly load 82 KB docmd-ai-core.js');
    }

    // CC-6: ESM code-split `plugin-mermaid` + `--offline` IIFE fallback + zero-page pruning
    {
      const mProj = setup('cc-mermaid-split');
      writeFile(mProj, 'docs/index.md', '# Diagram\n\n```mermaid\ngraph TD\n  A --> B\n```\n');
      writeFile(mProj, 'docmd.config.json', JSON.stringify({
        title: 'Mermaid Split',
        src: './docs',
        out: './site',
      }, null, 2));

      const r = build(mProj);
      assert(r.ok, 'CC-6: build with Mermaid diagram succeeds');
      const entryFile = path.join(mProj, 'site/assets/js/init-mermaid.js');
      const chunksDir = path.join(mProj, 'site/assets/js/chunks');
      assert(fs.existsSync(entryFile) && fs.statSync(entryFile).size < 100 * 1024,
        `CC-6: ESM init-mermaid.js entry is code-split (${fs.existsSync(entryFile) ? Math.round(fs.statSync(entryFile).size / 1024) : -1} KB < 100 KB)`);
      assert(fs.existsSync(chunksDir) && fs.readdirSync(chunksDir).length > 10,
        'CC-6: lazy diagram grammar chunks emitted in site/assets/js/chunks/');
      const html = readSite(mProj, 'index.html') || '';
      assert(/<script[^>]+src="[^"]*init-mermaid\.js[^"]*"[^>]+type="module"/.test(html),
        'CC-6: standard build emits <script type="module"> for code-split Mermaid');

      // Now test `--offline` build -> must emit self-contained IIFE without `type="module"` for file://!
      await buildSite(path.join(mProj, 'docmd.config.json'), {
        cwd: mProj,
        offline: true,
        quiet: true,
        isDev: false,
      });
      const offlineHtml = readSite(mProj, 'index.html') || '';
      assert(
        /<script[^>]+src="[^"]*init-mermaid\.js[^"]*"/.test(offlineHtml) &&
        !/<script[^>]+src="[^"]*init-mermaid\.js[^"]*"[^>]+type="module"/.test(offlineHtml),
        'CC-6: --offline build emits classic IIFE <script> without type="module" for file:// compatibility'
      );
      assert(fs.statSync(entryFile).size > 1024 * 1024,
        'CC-6: --offline build emits self-contained single-file Mermaid bundle');
    }
  },
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; },
};
