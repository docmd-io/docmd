/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * N-3 — `docmd migrate` accepts `--dry-run` for both source migrations
 * and `--upgrade`. Dry-run prints what would change and exits 0
 * without writing.
 *
 * Before the fix, the flag did not exist and there was no way to
 * preview a migration before committing to it.
 *
 * Run: `node tests/runner.js --only=migrate`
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
import { pathToFileURL } from 'node:url';

const { parseMarkdownSummaryNav } = await import(pathToFileURL(path.resolve(path.dirname(DOCMD), '../commands/migrate-helpers.js')).href);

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
  name: 'Migrate --dry-run is non-destructive (N-3)',
  emoji: '🧪',
  run: () => {

    // N-3 — source migration dry-run: mkdocs source, dry-run must NOT
    // create a backup directory or move any files, and must NOT write
    // docmd.config.js.
    {
      const dir = setup('migrate-30-n3-mkdocs-dry-run');
      writeFile(dir, 'mkdocs.yml', 'site_name: N3 Site\n');
      writeFile(dir, 'index.md', '# P1\n');
      writeFile(dir, 'docs/page.md', '# P2\n');

      let output = '';
      let code = -1;
      try {
        output = execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs', '--dry-run'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
        code = 0;
      } catch (e) {
        output = (typeof e.stdout === 'string' ? e.stdout : '') +
                 (typeof e.stderr === 'string' ? e.stderr : '');
        code = e.status == null ? -1 : e.status;
      }

      assert(code === 0, 'N-3: mkdocs dry-run exits 0');
      assert(/dry run: mkdocs migration/i.test(output), 'N-3: dry-run header mentions MkDocs');
      assert(/Would move/.test(output), 'N-3: dry-run lists files that would be moved');
      assert(/Would write/.test(output), 'N-3: dry-run mentions docmd.config.js');
      assert(/No changes made/.test(output), 'N-3: dry-run prints "No changes made"');

      // Original files must still exist unchanged.
      assert(fs.existsSync(path.join(dir, 'mkdocs.yml')), 'N-3: mkdocs.yml still exists after dry-run');
      assert(fs.existsSync(path.join(dir, 'index.md')), 'N-3: index.md still exists after dry-run');
      assert(fs.existsSync(path.join(dir, 'docs', 'page.md')), 'N-3: docs/page.md still exists after dry-run');
      // Backup directory must NOT exist.
      assert(!fs.existsSync(path.join(dir, 'mkdocs-backup')), 'N-3: no mkdocs-backup created during dry-run');
      // docmd.config.js must NOT exist.
      assert(!fs.existsSync(path.join(dir, 'docmd.config.js')), 'N-3: no docmd.config.js written during dry-run');
    }

    // N-3 — upgrade dry-run: must print the upgraded config and NOT
    // overwrite the original file.
    {
      const dir = setup('migrate-30-n3-upgrade-dry-run');
      const legacyConfig = {
        siteTitle: 'Legacy Site',
        srcDir: './docs',
        outputDir: './out',
        siteUrl: 'https://example.com',
        defaultLocale: 'en'
      };
      writeFile(dir, 'docmd.config.json', JSON.stringify(legacyConfig, null, 2) + '\n');
      const beforeBytes = fs.readFileSync(path.join(dir, 'docmd.config.json'));

      let output = '';
      let code = -1;
      try {
        output = execFileSync(process.execPath, [DOCMD, 'migrate', '--upgrade', '--dry-run'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
        code = 0;
      } catch (e) {
        output = (typeof e.stdout === 'string' ? e.stdout : '') +
                 (typeof e.stderr === 'string' ? e.stderr : '');
        code = e.status == null ? -1 : e.status;
      }

      assert(code === 0, 'N-3: upgrade dry-run exits 0');
      assert(/dry run: config upgrade/i.test(output), 'N-3: dry-run header mentions config upgrade');
      assert(/"title":\s*"Legacy Site"/.test(output), 'N-3: dry-run shows upgraded title');
      assert(/"url":/.test(output), 'N-3: dry-run shows upgraded url');

      const afterBytes = fs.readFileSync(path.join(dir, 'docmd.config.json'));
      assert(Buffer.compare(beforeBytes, afterBytes) === 0, 'N-3: original config file unchanged after upgrade dry-run');
    }

    // N-4 — upgrade covers the full legacy-key map. Run a real (non
    // dry-run) upgrade on a config that exercises every legacy key
    // and assert the upgraded file contains the new keys and does
    // NOT contain the old ones.
    {
      const dir = setup('migrate-30-n4-upgrade-coverage');
      writeFile(dir, 'docmd.config.json', JSON.stringify({
        siteTitle: 'Legacy',
        source: './md',
        outDir: './public',
        nav: [{ label: 'Home', path: '/' }],
        search: true,
        sidebar: { position: 'left' },
        theme: { defaultMode: 'dark', enableModeToggle: false, positionMode: 'bottom' }
      }, null, 2) + '\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--upgrade'], { cwd: dir, stdio: 'pipe' });

      const after = JSON.parse(fs.readFileSync(path.join(dir, 'docmd.config.json'), 'utf8'));
      assert(after.title === 'Legacy', 'N-4: siteTitle → title');
      assert(after.src === './md', 'N-4: source → src');
      assert(after.out === './public', 'N-4: outDir → out');
      assert(Array.isArray(after.navigation), 'N-4: nav → navigation (array preserved)');
      assert(after.plugins?.search !== undefined, 'N-4: top-level search → plugins.search');
      assert(after.layout?.sidebar?.position === 'left', 'N-4: top-level sidebar → layout.sidebar');
      assert(after.theme?.appearance === 'dark', 'N-4: theme.defaultMode → theme.appearance');
      assert(after.optionsMenu?.components?.themeSwitch === false, 'N-4: theme.enableModeToggle → optionsMenu.components.themeSwitch');
      assert(after.optionsMenu?.position === 'sidebar-bottom', 'N-4: theme.positionMode → optionsMenu.position');

      // Old keys must be gone.
      assert(after.siteTitle === undefined, 'N-4: old siteTitle key removed');
      assert(after.source === undefined, 'N-4: old source key removed');
      assert(after.outDir === undefined, 'N-4: old outDir key removed');
      assert(after.nav === undefined, 'N-4: old nav key removed');
      assert(after.search === undefined, 'N-4: old top-level search key removed');
      assert(after.sidebar === undefined, 'N-4: old top-level sidebar key removed');
      assert(after.theme?.defaultMode === undefined, 'N-4: old theme.defaultMode removed');
      assert(after.theme?.enableModeToggle === undefined, 'N-4: old theme.enableModeToggle removed');
      assert(after.theme?.positionMode === undefined, 'N-4: old theme.positionMode removed');
    }

    // N-10 — lockfiles and package manifests stay in place.
    {
      const dir = setup('migrate-fix-n10-lockfiles-stay');
      writeFile(dir, 'mkdocs.yml', 'site_name: N-10\n');
      writeFile(dir, 'package.json', '{"name":"test","dependencies":{"foo":"^1.0.0"}}\n');
      writeFile(dir, 'package-lock.json', '{"name":"test","lockfileVersion":3}\n');
      writeFile(dir, 'pnpm-lock.yaml', 'lockfileVersion: 6.0\n');
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docmd.config.json', '{"title":"N-10","src":"./docs","out":"./site"}\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });

      // Package manifests stay in cwd (not in backup)
      assert(fs.existsSync(path.join(dir, 'package.json')), 'N-10: package.json stays in cwd after migrate');
      assert(fs.existsSync(path.join(dir, 'package-lock.json')), 'N-10: package-lock.json stays in cwd after migrate');
      assert(fs.existsSync(path.join(dir, 'pnpm-lock.yaml')), 'N-10: pnpm-lock.yaml stays in cwd after migrate');
      // node_modules is excluded
      assert(fs.existsSync(path.join(dir, 'node_modules')) === false || !fs.statSync(path.join(dir, 'node_modules')).isDirectory(), 'N-10: node_modules is not in the backup');
      // Backup contains user content
      assert(fs.existsSync(path.join(dir, 'mkdocs-backup/docs/index.md')), 'N-10: backup contains moved content (mkdocs-backup/docs/index.md)');
    }

    // MkDocs nav: stops at the next top-level key, maps index.md to its
    // folder, and drops YAML quotes.
    {
      const dir = setup('migrate-mkdocs-nav');
      writeFile(dir, 'mkdocs.yml', [
        'site_name: Nav',
        'nav:',
        '  - Home: index.md',
        '  - Guide:',
        '    - Overview: guide/index.md',
        "  - 'Change Log': 'changelog.md'",
        'plugins:',
        '  - search',
        'markdown_extensions:',
        '  - admonition',
      ].join('\n'));
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docs/guide/index.md', '# Guide\n');
      writeFile(dir, 'docs/changelog.md', '# Changes\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      const navigation = JSON.parse(written.match(/navigation: (\[[\s\S]*?\n {2}\])/)[1].replace(/(\w+):/g, '"$1":'));
      assert(JSON.stringify(navigation) === JSON.stringify([
        { title: 'Home', path: '/' },
        { title: 'Guide', children: [{ title: 'Overview', path: '/guide/' }] },
        { title: 'Change Log', path: '/changelog/' },
      ]), 'MkDocs nav: plugins and extensions are not nav items, index.md maps to its folder, quotes are dropped');
    }

    // MkDocs nav: an external link stays external and a page listed
    // without a title is still a link.
    {
      const dir = setup('migrate-mkdocs-nav-external');
      writeFile(dir, 'mkdocs.yml', [
        'site_name: Nav',
        'nav:',
        '  - Home: index.md',
        '  - guide/config.md',
        '  - GitHub: https://github.com/example/project',
        '  - Unsafe: javascript:alert(1)',
      ].join('\n'));
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docs/guide/config.md', '# Config\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      const navigation = JSON.parse(written.match(/navigation: (\[[\s\S]*?\n {2}\])/)[1].replace(/(\w+):(?!\/\/)/g, '"$1":'));
      assert(JSON.stringify(navigation) === JSON.stringify([
        { title: 'Home', path: '/' },
        { title: 'config', path: '/guide/config/' },
        { title: 'GitHub', path: 'https://github.com/example/project', external: true },
        { title: 'Unsafe' },
      ]), 'MkDocs nav: safe external links keep their URL, bare pages become links, and unsafe URI schemes are dropped');
    }

    // MkDocs content tabs (`=== "Title"`) become tabs, also inside a list item
    // and with an admonition in the tab. Code blocks stay as they are.
    {
      const dir = setup('migrate-mkdocs-tabs');
      writeFile(dir, 'mkdocs.yml', 'site_name: Tabs\n');
      writeFile(dir, 'docs/index.md', [
        '# Install',
        '',
        '=== "npm"',
        '',
        '    ```sh',
        '    npm i x',
        '    ```',
        '',
        '    !!! note "Inner"',
        '        Text',
        '',
        '=== "yarn"',
        '',
        '    yarn add x',
        '',
        '===! "Other group"',
        '',
        '    other',
        '',
        '1. Step',
        '',
        '    === "Mac"',
        '',
        '        Open it',
        '',
        'Paragraph',
        '',
        '    === "indented code"',
        '',
        '```md',
        '=== "fenced code"',
        '```',
        '',
      ].join('\n'));

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });
      const page = fs.readFileSync(path.join(dir, 'docs/index.md'), 'utf8');
      assert(page.includes([
        '::: tabs',
        '::: tab "npm"',
        '',
        '```sh',
        'npm i x',
        '```',
        '',
        '::: callout info "Inner"',
        'Text',
        ':::',
        '::: /tab',
        '::: tab "yarn"',
        '',
        'yarn add x',
        '::: /tab',
        '::: /tabs',
        '',
        '::: tabs',
        '::: tab "Other group"',
        '',
        'other',
        '::: /tab',
        '::: /tabs',
      ].join('\n')), 'MkDocs tabs: `===` becomes a tabs container, `===!` starts a new one, and a nested admonition is converted');
      assert(page.includes('    ::: tabs\n    ::: tab "Mac"\n\n    Open it\n    ::: /tab\n    ::: /tabs'), 'MkDocs tabs: tabs inside a list item are converted and stay in the item');
      assert(page.includes('    === "indented code"') && page.includes('```md\n=== "fenced code"\n```'), 'MkDocs tabs: code blocks are not changed');

      execFileSync(process.execPath, [DOCMD, 'build'], { cwd: dir, stdio: 'pipe' });
      const html = fs.readFileSync(path.join(dir, 'site/index.html'), 'utf8');
      assert((html.match(/class="docmd-tabs"/g) || []).length === 3, 'MkDocs tabs: the built page has all three tab groups');
    }

    // N-22 (Docusaurus) — preserve original staticDir.
    {
      const dir = setup('migrate-fix-n22-docusaurus');
      writeFile(dir, 'docusaurus.config.js', [
        "module.exports = {",
        "  title: 'N-22-d',",
        "  staticDir: 'my-static',",
        "};"
      ].join('\n'));
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docmd.config.json', '{"title":"N-22-d","src":"./docs","out":"./site"}\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--docusaurus'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      assert(/out:\s*'my-static'/.test(written) || /out:\s*"my-static"/.test(written) || /out: 'my-static'/.test(written), 'N-22: Docusaurus staticDir "my-static" is preserved in the generated config');
    }

    // Docusaurus keeps images and downloads in static/; they must survive
    // the migration (docmd serves static/ at the site root too).
    {
      const dir = setup('migrate-docusaurus-static');
      writeFile(dir, 'docusaurus.config.js', "module.exports = { title: 'Static' };\n");
      writeFile(dir, 'docs/intro.md', '# Intro\n\n![Logo](/img/logo.png)\n');
      writeFile(dir, 'static/img/logo.png', 'png');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--docusaurus'], { cwd: dir, stdio: 'pipe' });
      assert(fs.existsSync(path.join(dir, 'static/img/logo.png')), 'Docusaurus: static/ is kept at the project root after migrate');
    }

    // N-22 (MkDocs) — preserve original site_dir.
    {
      const dir = setup('migrate-fix-n22-mkdocs');
      writeFile(dir, 'mkdocs.yml', [
        'site_name: N-22-m',
        'site_dir: my-site',
        ''
      ].join('\n'));
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docmd.config.json', '{"title":"N-22-m","src":"./docs","out":"./site"}\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      assert(/out:\s*['"]my-site['"]/.test(written), 'N-22: MkDocs site_dir "my-site" is preserved in the generated config');
    }

    // VitePress with a TypeScript config (`vitepress init` writes .vitepress/config.mts).
    {
      const dir = setup('migrate-vitepress-config-mts');
      writeFile(dir, '.vitepress/config.mts', "export default { title: 'VP TS' }\n");
      writeFile(dir, 'index.md', '# Home\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--vitepress'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      assert(/VP TS/.test(written), 'VitePress: .vitepress/config.mts is found and its title is used');
    }

    // VitePress at the project root (the `vitepress init` default): pages in folders are migrated.
    {
      const dir = setup('migrate-vitepress-root-subfolders');
      writeFile(dir, '.vitepress/config.mjs', "export default { title: 'VP' }\n");
      writeFile(dir, 'index.md', '# Home\n');
      writeFile(dir, 'guide/setup.md', '# Setup\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--vitepress'], { cwd: dir, stdio: 'pipe' });
      assert(fs.existsSync(path.join(dir, 'docs/guide/setup.md')), 'VitePress root layout: guide/setup.md is migrated to docs/');
      assert(!fs.existsSync(path.join(dir, 'docs/.vitepress')), 'VitePress root layout: .vitepress is not copied to docs/');
    }

    // N-9 — MkDocs nav: is parsed into the docmd navigation.
    {
      const dir = setup('migrate-fix-n9-mkdocs-nav');
      writeFile(dir, 'mkdocs.yml', [
        'site_name: N-9',
        'nav:',
        '  - Home: index.md',
        '  - Guide:',
        '    - Getting Started: guide/start.md',
        '    - Reference: guide/ref.md',
        ''
      ].join('\n'));
      writeFile(dir, 'docs/index.md', '# Home\n');
      writeFile(dir, 'docmd.config.json', '{"title":"N-9","src":"./docs","out":"./site"}\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--mkdocs'], { cwd: dir, stdio: 'pipe' });
      const written = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      assert(/navigation:\s*\[/.test(written), 'N-9: generated config has a navigation array');
      assert(/'Home'|"Home"/.test(written) && /path:\s*['"]\/['"]/.test(written), 'N-9: navigation contains the Home entry');
      assert(/'Guide'|"Guide"/.test(written) && /children/.test(written), 'N-9: multi-level nav (Guide with children) is preserved');
    }

    // No-flag invocation prints all 14 source flags plus --from, --auto, --upgrade, --dry-run.
    {
      const dir = setup('migrate-no-flags-help');
      let output = '';
      let code = 0;
      try {
        output = execFileSync(process.execPath, [DOCMD, 'migrate'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
      } catch (e) {
        output = (typeof e.stdout === 'string' ? e.stdout : '') + (typeof e.stderr === 'string' ? e.stderr : '');
        code = e.status == null ? -1 : e.status;
      }
      assert(code === 1, 'No flags: exits 1');
      for (const flag of ['--docusaurus', '--mkdocs', '--vitepress', '--starlight', '--mintlify', '--gitbook', '--nextra', '--fumadocs', '--vocs', '--rspress', '--docsify', '--mdbook', '--hugo', '--readme', '--fern', '--redocly', '--vuepress', '--docus', '--jekyll', '--github-wiki', '--from', '--auto', '--upgrade', '--dry-run']) {
        assert(output.includes(flag), `No flags: help output lists ${flag}`);
      }
    }

    // Mintlify v2 (docs.json) with --auto: converts <Check>, preserves logo & nav, enables mdx plugin.
    {
      const dir = setup('migrate-mintlify-auto');
      writeFile(dir, 'docs.json', JSON.stringify({
        name: 'Mint Starter',
        favicon: '/favicon.svg',
        logo: { light: '/logo/light.svg', dark: '/logo/dark.svg' },
        navigation: { pages: [{ group: 'Getting Started', pages: ['index', 'quickstart'] }] }
      }, null, 2));
      writeFile(dir, 'index.mdx', '# Intro\n\n<Check>Ready</Check>\n');
      writeFile(dir, 'quickstart.mdx', '# Quickstart\n\n<Note>Heads up</Note>\n');
      writeFile(dir, 'logo/light.svg', '<svg/>');
      writeFile(dir, 'favicon.svg', '<svg/>');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--auto'], { cwd: dir, stdio: 'pipe' });
      const cfg = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      const idx = fs.readFileSync(path.join(dir, 'docs/index.mdx'), 'utf8');
      const qs = fs.readFileSync(path.join(dir, 'docs/quickstart.mdx'), 'utf8');
      assert(cfg.includes('Mint Starter') && cfg.includes('mdx: true'), 'Mintlify: extracts title and enables plugins.mdx');
      assert(cfg.includes('Getting Started') && cfg.includes('/quickstart/'), 'Mintlify: converts navigation groups/pages');
      assert(fs.existsSync(path.join(dir, 'static/logo/light.svg')) && fs.existsSync(path.join(dir, 'static/favicon.svg')), 'Mintlify: moves logos and favicon to static/');
      assert(idx.includes('<Callout type="tip">Ready</Callout>'), 'Mintlify: converts <Check> to <Callout type="tip">');
      assert(qs.includes('<Callout type="info">Heads up</Callout>'), 'Mintlify: converts <Note> to <Callout type="info">');
    }

    // GitBook (.gitbook.yaml + SUMMARY.md + {% hint %}) with --from gitbook.
    {
      const dir = setup('migrate-gitbook-from');
      writeFile(dir, '.gitbook.yaml', 'root: ./\n');
      writeFile(dir, 'SUMMARY.md', '# Table of contents\n\n* [Welcome](README.md)\n* [Guide](guide/start.md)\n');
      writeFile(dir, 'README.md', '# Welcome\n\n{% hint style="warning" %}\nWatch out.\n{% endhint %}\n');
      writeFile(dir, 'guide/start.md', '# Start\n');

      execFileSync(process.execPath, [DOCMD, 'migrate', '--from', 'gitbook'], { cwd: dir, stdio: 'pipe' });
      const idx = fs.readFileSync(path.join(dir, 'docs/index.md'), 'utf8');
      const cfg = fs.readFileSync(path.join(dir, 'docmd.config.js'), 'utf8');
      assert(idx.includes('::: callout warning') && idx.includes('Watch out.'), 'GitBook: converts {% hint %} to native callout and renames README.md to index.md');
      assert(cfg.includes('/guide/start/'), 'GitBook: parses SUMMARY.md into navigation');
    }

    // Nextra (_meta.json), Fumadocs (meta.json), Rspress (:::tip{title="..."}), Docsify (?>), mdBook, Hugo (_index.md), ReadMe (> 📘).
    {
      const nextraDir = setup('migrate-nextra');
      writeFile(nextraDir, 'theme.config.tsx', 'export default { logo: <span>Nextra Docs</span> }\n');
      writeFile(nextraDir, 'pages/_meta.json', JSON.stringify({ index: 'Home', intro: 'Intro' }));
      writeFile(nextraDir, 'pages/index.mdx', '# Home\n');
      writeFile(nextraDir, 'pages/intro.mdx', '# Intro\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--nextra'], { cwd: nextraDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(nextraDir, 'docmd.config.js'), 'utf8').includes('Nextra Docs'), 'Nextra: extracts logo title and migrates pages/');

      const fumaDir = setup('migrate-fumadocs');
      writeFile(fumaDir, 'source.config.ts', 'export default {};\n');
      writeFile(fumaDir, 'content/docs/meta.json', JSON.stringify({ title: 'Docs', pages: ['index', 'guide'] }));
      writeFile(fumaDir, 'content/docs/index.mdx', '# Home\n');
      writeFile(fumaDir, 'content/docs/guide.mdx', '# Guide\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--fumadocs'], { cwd: fumaDir, stdio: 'pipe' });
      assert(fs.existsSync(path.join(fumaDir, 'docs/guide.mdx')) && fs.readFileSync(path.join(fumaDir, 'docmd.config.js'), 'utf8').includes('/guide/'), 'Fumadocs: migrates content/docs and parses meta.json');

      const rspressDir = setup('migrate-rspress');
      writeFile(rspressDir, 'rspress.config.ts', "export default { title: 'Rspress Demo' };\n");
      writeFile(rspressDir, 'docs/index.md', '# Home\n\n:::tip{title="Pro Tip"}\nHi\n:::\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--rspress'], { cwd: rspressDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(rspressDir, 'docs/index.md'), 'utf8').includes('::: callout tip "Pro Tip"'), 'Rspress: converts :::tip{title="..."} to native callout');

      const docsifyDir = setup('migrate-docsify');
      writeFile(docsifyDir, 'index.html', '<script>window.$docsify = { name: "Docsify Site" }</script>\n');
      writeFile(docsifyDir, '_sidebar.md', '* [Home](README.md)\n* [API](api.md)\n');
      writeFile(docsifyDir, 'README.md', '# Home\n\n?> Useful tip\n');
      writeFile(docsifyDir, 'api.md', '# API\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--docsify'], { cwd: docsifyDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(docsifyDir, 'docs/index.md'), 'utf8').includes('::: callout tip'), 'Docsify: converts ?> callout and parses _sidebar.md');

      const mdbookDir = setup('migrate-mdbook');
      writeFile(mdbookDir, 'book.toml', '[book]\ntitle = "My Book"\nsrc = "src"\n');
      writeFile(mdbookDir, 'src/SUMMARY.md', '- [Chapter 1](ch1.md)\n');
      writeFile(mdbookDir, 'src/ch1.md', '# Chapter 1\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--mdbook'], { cwd: mdbookDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(mdbookDir, 'docmd.config.js'), 'utf8').includes('My Book'), 'mdBook: extracts book.toml title and SUMMARY.md nav');

      const hugoDir = setup('migrate-hugo');
      writeFile(hugoDir, 'hugo.toml', 'title = "Hugo Site"\nbaseURL = "https://docs.example.com/"\n');
      writeFile(hugoDir, 'content/docs/_index.md', '# Docs\n\n{{< callout type="warning" >}}\nWarn\n{{< /callout >}}\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--hugo'], { cwd: hugoDir, stdio: 'pipe' });
      assert(fs.existsSync(path.join(hugoDir, 'docs/index.md')) && fs.readFileSync(path.join(hugoDir, 'docs/index.md'), 'utf8').includes('::: callout warning'), 'Hugo: renames _index.md to index.md and converts shortcodes');

      const readmeDir = setup('migrate-readme');
      writeFile(readmeDir, 'docs/_order.yaml', '- intro\n');
      writeFile(readmeDir, 'docs/intro.md', '---\ntitle: Intro\nexcerpt: Short desc\n---\n\n> 📘 Note\n> Body line\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--readme'], { cwd: readmeDir, stdio: 'pipe' });
      const rmMd = fs.readFileSync(path.join(readmeDir, 'docs/intro.md'), 'utf8');
      assert(rmMd.includes('description: Short desc') && rmMd.includes('::: callout info "Note"'), 'ReadMe: maps excerpt to description and converts emoji callouts');

      // Every page exported by ReadMe has a nested `metadata:` block. Dropping only its first line
      // left invalid YAML behind, and the page lost its title, description and other fields.
      const readmeMetaDir = setup('migrate-readme-metadata');
      writeFile(readmeMetaDir, 'docs/_order.yaml', '- intro\n');
      writeFile(readmeMetaDir, 'docs/intro.md', "---\ntitle: Getting Started\nexcerpt: Short desc\nhidden: false\nmetadata:\n  title: ''\n  description: ''\n\n  robots: index\nnext:\n  description: ''\n---\n\nBody line\n");
      execFileSync(process.execPath, [DOCMD, 'migrate', '--readme'], { cwd: readmeMetaDir, stdio: 'pipe' });
      const rmMetaMd = fs.readFileSync(path.join(readmeMetaDir, 'docs/intro.md'), 'utf8');
      assert(rmMetaMd === "---\ntitle: Getting Started\ndescription: Short desc\nhidden: false\nnext:\n  description: ''\n---\n\nBody line\n", 'ReadMe: drops the whole metadata block and keeps the other fields');
      execFileSync(process.execPath, [DOCMD, 'build'], { cwd: readmeMetaDir, stdio: 'pipe' });
      const rmMetaHtml = readSite(readmeMetaDir, 'intro/index.html') || '';
      assert(/<title>[^<]*Getting Started/.test(rmMetaHtml) && rmMetaHtml.includes('Short desc'), 'ReadMe: the built page has the title and description from the frontmatter');

      // Fern, Redocly, VuePress, Docus, Jekyll, GitHub Wiki
      const fernDir = setup('migrate-fern');
      writeFile(fernDir, 'fern/docs.yml', 'title: Fern Docs\n');
      writeFile(fernDir, 'fern/pages/welcome.mdx', '# Welcome\n\n<Note>From Fern</Note>\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--auto'], { cwd: fernDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(fernDir, 'docs/welcome.mdx'), 'utf8').includes('<Callout type="info">From Fern</Callout>'), 'Fern: auto-detected and converts <Note>');

      const redoclyDir = setup('migrate-redocly');
      writeFile(redoclyDir, 'redocly.yaml', 'title: Redocly Realm\n');
      writeFile(redoclyDir, 'docs/index.md', '# API\n\n{% admonition type="warning" name="Rate Limit" %}\n100 rpm\n{% /admonition %}\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--redocly'], { cwd: redoclyDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(redoclyDir, 'docs/index.md'), 'utf8').includes('::: callout warning "Rate Limit"'), 'Redocly: converts {% admonition %} to callout');

      const vp2Dir = setup('migrate-vuepress');
      writeFile(vp2Dir, '.vuepress/config.js', "module.exports = { title: 'VuePress Docs' };\n");
      writeFile(vp2Dir, 'README.md', '# Home\n\n::: tip\nVP2 tip\n:::\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--vuepress'], { cwd: vp2Dir, stdio: 'pipe' });
      assert(fs.existsSync(path.join(vp2Dir, 'docs/index.md')) && fs.readFileSync(path.join(vp2Dir, 'docs/index.md'), 'utf8').includes('::: callout tip'), 'VuePress: renames README.md to index.md and converts containers');

      const docusDir = setup('migrate-docus');
      writeFile(docusDir, 'nuxt.config.ts', "export default defineNuxtConfig({});\n");
      writeFile(docusDir, 'app.config.ts', "export default defineAppConfig({ docus: { title: 'Docus Docs' } });\n");
      writeFile(docusDir, 'content/index.md', '# Docus\n\n:::alert\nHi\n:::\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--docus'], { cwd: docusDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(docusDir, 'docmd.config.js'), 'utf8').includes('Docus Docs'), 'Docus: extracts app.config title and migrates content/');

      const jekyllDir = setup('migrate-jekyll');
      writeFile(jekyllDir, '_config.yml', 'title: Jekyll Docs\nurl: https://example.org\n');
      writeFile(jekyllDir, 'docs/guide.md', '---\ntitle: Guide\nlayout: default\nnav_order: 2\n---\n\n# Guide\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--jekyll'], { cwd: jekyllDir, stdio: 'pipe' });
      assert(fs.readFileSync(path.join(jekyllDir, 'docs/guide.md'), 'utf8').includes('order: 2'), 'Jekyll: maps nav_order to order and drops layout');

      const wikiDir = setup('migrate-github-wiki');
      writeFile(wikiDir, 'Home.md', '# Project Wiki\n\nSee [[Getting Started]] and [[API|API-Reference]].\n');
      writeFile(wikiDir, '_Sidebar.md', '* [Home](Home.md)\n* [Getting Started](Getting-Started.md)\n');
      writeFile(wikiDir, 'Getting-Started.md', '# Getting Started\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--github-wiki'], { cwd: wikiDir, stdio: 'pipe' });
      const wikiIdx = fs.readFileSync(path.join(wikiDir, 'docs/index.md'), 'utf8');
      assert(wikiIdx.includes('[Getting Started](/getting-started/)') && wikiIdx.includes('[API](/api-reference/)'), 'GitHub Wiki: renames Home.md and converts [[Wiki Links]]');
    }

    // Nested SUMMARY.md / _sidebar.md entries reach the sidebar of the built site.
    for (const { source, marker, list, root = '' } of [
      { source: 'gitbook', marker: ['.gitbook.yaml', 'root: ./\n'], list: 'SUMMARY.md' },
      { source: 'mdbook', marker: ['book.toml', '[book]\ntitle = "Book"\n'], list: 'SUMMARY.md', root: 'src/' },
      { source: 'docsify', marker: ['index.html', '<script>window.$docsify = {}</script>\n'], list: '_sidebar.md' },
      { source: 'github-wiki', marker: ['Home.md', '# Home\n'], list: '_Sidebar.md' },
    ]) {
      const dir = setup(`migrate-nested-nav-${source}`);
      writeFile(dir, ...marker);
      writeFile(dir, `${root}${list}`, '* [Welcome](README.md)\n* [Guide](guide/README.md)\n  * [Install](guide/install.md)\n');
      writeFile(dir, `${root}README.md`, '# Welcome\n');
      writeFile(dir, `${root}guide/README.md`, '# Guide\n');
      writeFile(dir, `${root}guide/install.md`, '# Install\n');
      execFileSync(process.execPath, [DOCMD, 'migrate', '--from', source], { cwd: dir, stdio: 'pipe' });
      execFileSync(process.execPath, [DOCMD, 'build'], { cwd: dir, stdio: 'pipe' });
      const submenu = (readSite(dir, 'guide/install/index.html') || '').match(/<ul class="submenu">[\s\S]*?<\/ul>/);
      assert(submenu && submenu[0].includes('Install'), `${source}: nested entry is in the sidebar of the built site`);
    }

    // Nesting rules of the shared list parser. `A(B)` means B is a child of A.
    {
      const outline = (items) => items.map((i) => i.title + (i.children ? `(${outline(i.children)})` : '')).join(' ');
      for (const [name, list, expected] of [
        ['three levels, then back to the top', '* [A](a.md)\n  * [B](b.md)\n    * [C](c.md)\n* [D](d.md)', 'A(B(C)) D'],
        ['4 spaces and blank lines', '- [A](a.md)\n\n    - [B](b.md)\n\n    - [C](c.md)\n', 'A(B C)'],
        ['a tab is as deep as 4 spaces', '* [A](a.md)\n\t* [B](b.md)\n    * [C](c.md)\n* [D](d.md)\n  * [E](e.md)\n\t* [F](f.md)\n', 'A(B C) D(E(F))'],
        ['below a heading', '* [A](a.md)\n\n## G\n\n* [B](b.md)\n  * [C](c.md)\n', 'A G(B(C))'],
        ['below an external link and a draft', '* [A](https://example.com)\n  * [B](b.md)\n* [C]()\n  * [D](d.md)\n', 'A(B) C(D)'],
        ['a comment or a wrapped line keeps the parent', '* [A](a.md)\n<!--\n  * [Old](old.md)\n-->\n  * [B](b.md)\nmore text\n    * [C](c.md)\n', 'A(B(C))'],
        ['an item without a link does not give its links to the item above', '* [A](a.md)\n* Text\n  * [B](b.md)\n* [C](c.md)\n  1. [Number](n.md)\n     * [D](d.md)\n', 'A B C(D)'],
      ]) {
        const actual = outline(parseMarkdownSummaryNav(list));
        assert(actual === expected, `Nested nav: ${name} (${actual})`);
      }
    }
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; }
};