/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import path from 'path';
import { fileURLToPath } from 'url';
import nativeFs from 'fs';
import { fsUtils as fs, WorkerPool } from '@docmd/utils';
import { loadConfig, serializeConfigForWorker } from '../utils/config-loader.js';
import { TUI, type Engine, type ResolvedAsset } from '@docmd/api';
import {
  loadPlugins,
  getPluginLoadErrors,
  preflightEnsureRuntimeDeps,
  getProjectStore,
  loadEngine,
  resolveEngine,
  createScopedEngine,
  shutdownEngines,
  type PreflightRequirements,
} from '@docmd/runtime';
import { flushNormaliserWarnings, setNormaliserVerbose } from '@docmd/parser';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { resolveUiAsset } from '../server/ui-assets.js';
import { resolveTemplate } from '../engine/template-resolver.js';
import { copyResolvedAssets, minifyOutputAssets, prepareAssets, resolveBuildAssets } from '../engine/assets.js';
import { buildLocales, generateLocaleRedirect } from '../engine/i18n.js';
import { NOT_FOUND_DEFAULTS } from '../utils/config-schema.js';
import { inspectDocsContent } from './doctor-inspector.js';
import { clearGitInfoCache } from '../engine/generator.js';
import {
  computeProjectFingerprint,
  readProjectBuildCache,
  writeProjectBuildCache,
  MarkdownParseCache,
} from '../engine/build-cache.js';

// Core package version — threaded through to renderPages for the
// <meta name="generator"> tag so it stays in sync with @docmd/core.
const _pkgUrl = new URL('../../package.json', import.meta.url);
const pkg = JSON.parse(nativeFs.readFileSync(_pkgUrl, 'utf8')) as { version: string };

function withResolvedAssets<T extends object>(ctx: T, assets: readonly ResolvedAsset[]): T & { readonly resolvedAssets: readonly ResolvedAsset[] } {
  return Object.defineProperty(ctx, 'resolvedAssets', {
    value: assets,
    enumerable: true,
    configurable: false,
    writable: false
  }) as T & { readonly resolvedAssets: readonly ResolvedAsset[] };
}

export async function buildSite(configPath: string, opts: any = {}) {

  // Defaults to prevent ReferenceErrors
  const options = {
    isDev: opts.isDev || false,
    offline: opts.offline || false,
    quiet: opts.quiet || false,
    showStats: opts.showStats || false,   // Show version/locale stats even when quiet
    onProgress: opts.onProgress || null,  // External progress callback
    targetFiles: opts.targetFiles || null, // Optional: only rebuild specific files
    verbose: opts.verbose === true || process.env.DOCMD_VERBOSE === 'true',
    strict: opts.strict || false,
    noCache: opts.noCache === true || opts.force === true || process.env.DOCMD_NO_CACHE === 'true',
    skipHeavyPlugins: opts.skipHeavyPlugins === true,
    // D-H1: honour an explicit `cwd` override. Previously the build always
    // used `process.cwd()`, so calling `buildSite('/abs/path/config.json')`
    // from a different cwd would still look for `docs/` and `site/` next
    // to the caller's cwd. The fix honours `opts.cwd` when supplied, and
    // otherwise defaults to `path.dirname(configPath)` so the build
    // naturally follows the config file's location.
    cwd: opts.cwd || path.dirname(configPath) || process.cwd()
  };

  // Per-warning normaliser logging is opt-in via --verbose / DOCMD_VERBOSE
  // so dev-server output stays quiet while CI / verbose builds get the
  // full breakdown of every container-normaliser issue.
  if (options.verbose) setNormaliserVerbose(true);

  const CWD = options.cwd;

  // ── Multi-Project (Workspace) Detection ──────────────────────────
  // If we're NOT already inside a workspace build (no env var set),
  // check if the root config has workspace settings.
  //
  // Phase 3 PR 3.C (F8): this block is wrapped in a try/catch so that
  // workspace validation errors (duplicate prefix, missing source
  // directory, no root project) are surfaced via `TUI.error` and exit
  // 1, rather than bubbling up as a raw JS stack trace with exit 0
  // (the `buildWorkspace` call itself throws plain `Error` objects
  // that nothing else catches).
  if (!process.env.DOCMD_PROJECT_OUT) {
    try {
      const { detectWorkspace, buildWorkspace } = await import('../engine/workspace.js');
      const workspaceConfig = await detectWorkspace(configPath);
      if (workspaceConfig) {
        await buildWorkspace(workspaceConfig, options);
        return;
      }
    } catch (wsErr: any) {
      if (!options.isDev && !options.quiet) {
        TUI.error('Workspace validation failed', wsErr.message || String(wsErr));
        if (process.env.npm_lifecycle_event === 'test' || process.env.CI) {
          console.error(wsErr.stack);
        }
        process.exit(1);
      }
      throw wsErr;
    }
  }

  // Start build timer
  const elapsed = TUI.timer();
  const prevDocmdStrict = process.env.DOCMD_STRICT;

  // 1. Load Config (Zero-Config aware)
  try {
    const config = await loadConfig(configPath, { isDev: options.isDev, quiet: options.quiet, _globalDefaults: opts._globalDefaults, cwd: options.cwd, strict: options.strict || undefined });
    config._workspace = opts._workspace || null;
    config._activePrefix = opts._activePrefix || '/';
    config._globalDefaults = opts._globalDefaults || null;
    config.offline = options.offline || false;
    if (options.strict) {
      config.strict = true;
    }
    if (config.strict) {
      process.env.DOCMD_STRICT = 'true';
    }

    clearGitInfoCache();

    // Use V3 labels (config.out / config.src) which are normalized by config-schema
    const rootOutputDir = path.resolve(CWD, config.out);
    const liveServer = opts.liveServer === true;
    const projectStore = getProjectStore(CWD);
    const buildCacheDir = projectStore.getCacheDir('build');
    const canUseProjectCache =
      !options.targetFiles &&
      !options.noCache &&
      !options.skipHeavyPlugins &&
      projectStore.canPersist();

    let projectFingerprint = '';
    if (canUseProjectCache) {
      const extraConfigKey = JSON.stringify({
        globalDefaults: opts._globalDefaults || null,
        workspaceProjects: opts._workspace?.projects || null,
        workspaceSwitcher: opts._workspace?.switcher || null,
        activePrefix: opts._activePrefix || '/',
        out: config.out || 'site',
        src: config.src || 'docs',
        minify: config.minify !== false,
      });
      projectFingerprint = computeProjectFingerprint({
        projectRoot: CWD,
        outputDir: rootOutputDir,
        coreVersion: pkg.version,
        isDev: options.isDev,
        offline: options.offline,
        liveServer,
        templateName: String(config.template || config.theme?.template || 'default'),
        sharedAssetsDir: opts._sharedAssetsDir,
        extraConfigKey,
      });

      const cachedRecord = readProjectBuildCache(buildCacheDir, rootOutputDir);
      if (cachedRecord && cachedRecord.fingerprint === projectFingerprint) {
        if (!options.isDev && !options.quiet) {
          TUI.success(`Up to date (cached). ${cachedRecord.pages} pages verified in ${elapsed()}.`);
        }
        return { pages: cachedRecord.pages, concerns: cachedRecord.concerns, cached: true };
      }
    }

    // Copy shared workspace assets only when a rebuild actually runs
    if (opts._sharedAssetsDir && nativeFs.existsSync(opts._sharedAssetsDir)) {
      await fs.ensureDir(path.join(rootOutputDir, 'assets'));
      await fs.copy(opts._sharedAssetsDir, path.join(rootOutputDir, 'assets'));
    }

    // Initialize global WorkerPool (or use provided one)
    const workerScript = path.resolve(__dirname, '../engine/worker-parser.js');
    const workerConfig = serializeConfigForWorker(config);
    const workerPool = opts.workerPool || new WorkerPool(workerScript, { config: workerConfig, cwd: process.cwd() });
    config._workerPool = workerPool;

    // Pre-flight check: ensure missing plugins/templates/engines/search are installed together
    const preflightReqs: PreflightRequirements = {
      templates: [],
      plugins: [],
      engines: [],
      semanticSearch: false,
    };
    if (config.template) preflightReqs.templates!.push(config.template);
    if (config.theme?.template) preflightReqs.templates!.push(config.theme.template);
    if (config.site?.template) preflightReqs.templates!.push(config.site.template);
    if (config.engine) preflightReqs.engines!.push(config.engine);
    if (config.plugins) {
      if (Array.isArray(config.plugins)) {
        preflightReqs.plugins!.push(...config.plugins);
      } else if (typeof config.plugins === 'object') {
        for (const [k, v] of Object.entries(config.plugins)) {
          if (v !== false) preflightReqs.plugins!.push(k);
          if (k === 'search' && (v as any)?.semantic) preflightReqs.semanticSearch = true;
        }
      }
    }
    if (config.search?.semantic || config.search?.engine === 'semantic') {
      preflightReqs.semanticSearch = true;
    }
    if (!options.targetFiles && !opts.skipPreflight) {
      await preflightEnsureRuntimeDeps(preflightReqs, process.cwd());
    }

    const hooks = await loadPlugins(config, { resolvePaths: [__dirname], isDev: options.isDev, liveServer });

    // Live-server builds (programmatic only, used by `docmd serve` with
    // actions on; no CLI flag) ship the client bridge that opens the action
    // WebSocket, through the normal asset pipeline.
    if (liveServer) {
      hooks.assets.push(Object.assign(
        async () => [{ type: 'js' as const, path: resolveUiAsset('js/docmd-api.js'), url: 'assets/js/docmd-api.js', position: 'body' as const }],
        { _pluginName: 'docmd-api' },
      ));
    }

    // Phase 3 PR 3.A (F6): a plugin the user listed in `config.plugins` but
    // which failed to load is a build failure, not a warning. Without this
    // check, `docmd build` exits 0 even when a plugin is missing — the
    // site still builds but the user has no way to know a plugin was
    // dropped unless they read the warning text.
    // N-12: list each failed plugin by name and reason in the TUI, so
    // the operator doesn't have to dig through the error message string.
    const loadErrors = getPluginLoadErrors();
    if (loadErrors.length > 0) {
      if (!options.isDev && !options.quiet) {
        TUI.error(`${loadErrors.length} plugin(s) could not be loaded`, '');
        for (const e of loadErrors) {
          console.error(`  ${TUI.red('•')} ${e.plugin} — ${e.message}`);
        }
      }
      const lines = loadErrors.map((e) => `${e.plugin}: ${e.message}`);
      throw new Error(
        `Build failed: ${loadErrors.length} plugin(s) could not be loaded:\n` +
        lines.map((l) => `  - ${l}`).join('\n')
      );
    }

    // Execute onConfigResolved hooks
    for (const fn of hooks.onConfigResolved) {
      await fn(config);
    }

    const buildHash = Date.now().toString(36);
    const _buildId   = `${buildHash}-${Math.random().toString(36).slice(2,7)}`;

    await fs.ensureDir(rootOutputDir);

    // Initialize shared build engine and per-file Markdown parse cache
    const parseCache = !options.noCache && projectStore.canPersist()
      ? new MarkdownParseCache(buildCacheDir)
      : null;
    const requestedEngine = String(config.engine || 'js').toLowerCase();
    let buildEngine: Engine | null = null;
    try {
      buildEngine = requestedEngine === 'auto'
        ? await resolveEngine(['rust', 'python', 'js'])
        : await loadEngine(requestedEngine);
    } catch {
      buildEngine = await loadEngine('js').catch(() => null);
    }

    // ── TUI: Build section header ──────────────────────────
    if (!options.quiet) {
      TUI.section('Build');
      const details = TUI.extractProjectDetails(config, rootOutputDir, CWD);
      TUI.projectDetails(details);
      TUI.footer(); // close Build — Data Indexing and progress appear in clean air
    }

    let resolvedAssets: readonly ResolvedAsset[];

    // Preserve the existing full-build timing: plugin declarations are first
    // requested after core/theme/user assets have been prepared. Resolve them
    // once at that boundary, then reuse the same snapshot everywhere else.
    // File copying + smart minification happen right after page rendering so
    // unmatched conditional/triggered assets are dynamically pruned.
    if (!options.targetFiles) {
      await prepareAssets(config, rootOutputDir, options);
      resolvedAssets = await resolveBuildAssets(hooks);
    } else {
      // Targeted rebuilds intentionally skip copying, as before, but rendering
      // still needs the declaration catalog for page tags.
      resolvedAssets = await resolveBuildAssets(hooks);
    }

    const usedConditionalAssets = new Set<ResolvedAsset>();

    // Open Data Indexing before buildLocales so git (onBeforeBuild) runs inside it.
    // Search (indexing phase below) is appended to the same open section.
    const INDEXING_PLUGINS = new Set(['search']);
    const indexingHooks   = hooks.onPostBuild.filter((fn: any) => INDEXING_PLUGINS.has(fn._pluginName));
    const publishingHooks = hooks.onPostBuild.filter((fn: any) => !INDEXING_PLUGINS.has(fn._pluginName));
    const hasIndexingWork = !options.targetFiles && (
      (hooks.onBeforeBuild?.length ?? 0) > 0 || indexingHooks.length > 0
    );
    if (hasIndexingWork && !options.quiet) TUI.section('Data Indexing', TUI.blue);

    const allGeneratedPages = await buildLocales({
      config,
      rootOutputDir,
      hooks,
      buildHash,
      options: {
        ...options,
        _buildId,
        _buildEngine: buildEngine,
        _projectStore: projectStore,
        _parseCache: parseCache,
        _usedConditionalAssets: usedConditionalAssets,
      } as any,
      CWD,
      onProgress: options.onProgress,
      targetFiles: options.targetFiles,
      coreVersion: pkg.version,
      resolvedAssets
    });

    // Copy unconditional + matched conditional/triggered plugin & template assets,
    // then run the smart post-copy production minifier across all output assets.
    if (!options.targetFiles) {
      await copyResolvedAssets(resolvedAssets, rootOutputDir, usedConditionalAssets);
      await minifyOutputAssets(config, rootOutputDir, resolvedAssets, options);
    }

    // --- i18n ROOT REDIRECT ---
    await generateLocaleRedirect(config, rootOutputDir);

    // --- i18n PAGE MANIFEST ---
    // Emit a tiny JS file mapping locale IDs to their available page paths.
    // The client-side language switcher uses this for instant page-existence
    // checks - zero HEAD fetches, works offline, CDN-agnostic.
    if (config.i18n && config.i18n.locales) {
      const defaultLocale = config.i18n.default || '';
      const localeIds = new Set(config.i18n.locales.map((l: any) => l.id));
      const manifest: Record<string, string[]> = {};

      for (const page of allGeneratedPages) {
        const segments = page.outputPath.split('/');
        const firstSeg = segments[0];
        let localeId = defaultLocale;
        let pagePath: string;

        if (localeIds.has(firstSeg) && firstSeg !== defaultLocale) {
          localeId = firstSeg;
          pagePath = '/' + segments.slice(1).join('/');
        } else {
          pagePath = '/' + page.outputPath;
        }

        // Normalize: /index.html → /, /foo/index.html → /foo
        pagePath = pagePath.replace(/\/index\.html$/, '') || '/';

        if (!manifest[localeId]) manifest[localeId] = [];
        manifest[localeId].push(pagePath);
      }

      const manifestJs = `window.DOCMD_LOCALE_PAGES=${JSON.stringify(manifest)};`;
      const manifestPath = path.join(rootOutputDir, 'assets', 'js', 'docmd-i18n-manifest.js');
      await fs.ensureDir(path.dirname(manifestPath));
      await fs.writeFile(manifestPath, manifestJs);
    }

    // --- 3. GENERATE CUSTOM 404 PAGE (full builds only) ---
    if (!options.targetFiles) {
      const { renderTemplateAsync } = await import('@docmd/parser/dist/html-renderer.js');
      const ui = await import('@docmd/ui');

      // Resolve default locale (falls back to 'en' when no i18n configured).
      const defaultLocaleId =
        (config.i18n?.default as string)
        || (Array.isArray(config.i18n?.locales) && config.i18n.locales[0]?.id)
        || 'en';
      const activeLocale = (Array.isArray(config.i18n?.locales)
        ? config.i18n.locales.find((l: any) => l.id === defaultLocaleId)
        : null) || { id: defaultLocaleId };

      const notFoundStrings = ui.loadTranslations(defaultLocaleId);
      const t = ui.createT(notFoundStrings);

      const resolvedTitle = config.notFound?.title
        || t('pageNotFound')
        || NOT_FOUND_DEFAULTS.title;
      const resolvedContent = config.notFound?.content
        || t('pageNotFoundMsg')
        || NOT_FOUND_DEFAULTS.content;

      const resolved404 = resolveTemplate({
        type: '404',
        pagePath: '/404.html',
        frontmatter: {},
        config,
      });
      const notFoundTemplatePath = resolved404.templatePath || path.join(ui.getTemplatesDir(), '404.ejs');
      let notFoundTemplateStr = '';
      if (await fs.exists(notFoundTemplatePath)) {
        notFoundTemplateStr = await fs.readFile(notFoundTemplatePath, 'utf8');
      } else {
        notFoundTemplateStr = `<h1>404</h1><p>Page Not Found</p>`;
      }

      const activePalette = (config.theme?.palette && typeof config.theme.palette === 'string') ? config.theme.palette : 'default';
      const activeFont = config.theme?.font || 'default';
      const activeTemplateSlug = String(config.template || config.theme?.template || 'default').replace(/^@docmd\//, '').replace(/^template-/, '');
      const tplMeta = (hooks.templateMeta || []).find((m: any) =>
        String(m.name || '').replace(/^@docmd\//, '').replace(/^template-/, '') === activeTemplateSlug
      );
      const templatePaletteCss = tplMeta?.paletteCss ? path.basename(tplMeta.paletteCss) : '';

      const themeInitPath = path.join(ui.getTemplatesDir(), 'partials', 'theme-init.js');
      const themeInitScript = (await fs.exists(themeInitPath)) ? `<script>${await fs.readFile(themeInitPath, 'utf8')}</script>` : '';

      const absoluteRoot = config.base && config.base !== '/' ? config.base.replace(/\/$/, '') + '/' : '/';

      const full404Html = await renderTemplateAsync(notFoundTemplateStr, {
        pageTitle: resolvedTitle,
        siteTitle: config.title || config.siteTitle || 'docmd',
        title: resolvedTitle,
        content: resolvedContent,
        logo: config.logo,
        t,
        activeLocale,
        coreVersion: pkg.version,
        relativePathToRoot: absoluteRoot,
        buildHash,
        appearance: config.theme?.appearance || config.theme?.defaultMode || 'system',
        defaultMode: config.theme?.appearance || config.theme?.defaultMode || 'system',
        palette: activePalette,
        font: activeFont,
        templatePaletteCss,
        theme: config.theme,
        customCssFiles: config.theme.customCss || [],
        faviconLinkHtml: config.favicon
          ? `<link rel="icon" href="${absoluteRoot}${config.favicon.replace(/^\//, '')}">`
          : `<link rel="icon" href="${absoluteRoot}assets/favicon.ico">`,
        themeInitScript
      });

      await fs.writeFile(path.join(rootOutputDir, '404.html'), full404Html);

      const rootNoJekyllPath = path.join(rootOutputDir, '.nojekyll');
      if (!nativeFs.existsSync(rootNoJekyllPath)) {
        await fs.writeFile(rootNoJekyllPath, '');
      }

      // --- 4. GENERATE STATIC REDIRECTS ---
      if (config.redirects && Object.keys(config.redirects).length > 0) {
        for (const [from, to] of Object.entries(config.redirects)) {
          let cleanFrom = from.replace(/^\//, '');
          if (!cleanFrom.endsWith('.html')) cleanFrom = path.join(cleanFrom, 'index.html');

          const redirectPath = path.join(rootOutputDir, cleanFrom);
          const redirectHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Redirecting...</title><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"><script>window.location.replace("${to}");</script></head><body><p>Redirecting to <a href="${to}">${to}</a>...</p></body></html>`;

          await fs.ensureDir(path.dirname(redirectPath));
          await fs.writeFile(redirectPath, redirectHtml);
        }
      }
    }

    // --- 5. Post Build Hooks ---
    // Only run on full builds. Split into:
    //   Data Indexing → search (appended to already-open section from git above)
    //   Publishing    → sitemap, llms, pwa, etc.
    if (!options.targetFiles) {
      const postBuildCtx = withResolvedAssets({
        config,
        pages:     allGeneratedPages,
        outputDir: rootOutputDir,
        log: (msg: string, status: 'DONE'|'SKIP'|'FAIL'|'WAIT' = 'DONE') => {
          if (!options.quiet) TUI.step(msg, status, TUI.blue);
        },
        tui:     TUI,
        options: { ...options, quiet: options.quiet },
        runWorkerTask(modulePath: string, functionName: string, args: any[]) {
          if (!config._workerPool) throw new Error('WorkerPool is not initialized');
          return config._workerPool.runTask({ type: 'plugin-task', modulePath, functionName, args });
        }
      }, resolvedAssets);

      // Helper to build a plugin-scoped postBuild context with isolated cacheDir & sandboxed engine
      const makePluginPostBuildCtx = (
        pluginName: string,
        logFn: (msg: string, status?: 'DONE'|'SKIP'|'FAIL'|'WAIT') => void,
      ) => {
        const cacheDir = projectStore.getPluginCacheDir(pluginName);
        const scopedEngine = buildEngine
          ? createScopedEngine(buildEngine, { projectRoot: CWD, outputDir: rootOutputDir, cacheDir })
          : undefined;
        return withResolvedAssets({
          ...postBuildCtx,
          engine: scopedEngine,
          cacheDir,
          projectStore,
          log: logFn,
        }, resolvedAssets);
      };

      // Indexing — search runs in the already-open Data Indexing section
      if (!options.skipHeavyPlugins) {
        for (const fn of indexingHooks) {
          const pluginName = String((fn as any)._pluginName || 'search');
          await fn(makePluginPostBuildCtx(pluginName, postBuildCtx.log));
        }
      }
      if (hasIndexingWork && !options.quiet) TUI.footer(TUI.blue);

      // Publishing — independent publishing plugins run in parallel; PWA runs last
      // so its precache manifest sees every generated artifact (sitemap, llms, okf, etc.).
      if (publishingHooks.length > 0 && !options.skipHeavyPlugins) {
        if (!options.quiet) TUI.section('Publishing', TUI.blue);
        const FINAL_PUBLISHING = new Set(['pwa']);
        const parallelPublishing = publishingHooks.filter((fn: any) => !FINAL_PUBLISHING.has(fn._pluginName));
        const finalPublishing = publishingHooks.filter((fn: any) => FINAL_PUBLISHING.has(fn._pluginName));

        const runPubHook = async (fn: any) => {
          const pluginName = String(fn._pluginName || 'plugin');
          const entries: Array<{ msg: string; status: 'DONE'|'SKIP'|'FAIL'|'WAIT' }> = [];
          const pluginCtx = makePluginPostBuildCtx(pluginName, (msg: string, status: 'DONE'|'SKIP'|'FAIL'|'WAIT' = 'DONE') => {
            entries.push({ msg, status });
          });
          await fn(pluginCtx);
          return { pluginName, entries };
        };

        const parallelResults = await Promise.all(parallelPublishing.map(runPubHook));
        if (!options.quiet) {
          for (const res of parallelResults) {
            TUI.pluginTree(res.pluginName, res.entries, TUI.blue);
          }
        }
        for (const fn of finalPublishing) {
          const res = await runPubHook(fn);
          if (!options.quiet) TUI.pluginTree(res.pluginName, res.entries, TUI.blue);
        }
        if (!options.quiet) TUI.footer(TUI.blue);
      }

      // Update `.docmd/state.json` if project is writable (no-op on read-only FS)
      if (!options.isDev && projectStore.canPersist()) {
        projectStore.writeState({
          docmdVersion: pkg.version,
          lastBuildAt: new Date().toISOString(),
          engine: buildEngine?.name || requestedEngine,
        });
        projectStore.ensureGitignored();
      }
    }

    let doctorConcerns = 0;
    if (!options.isDev && !options.targetFiles && !options.skipHeavyPlugins) {
      const srcDirAbs = path.resolve(CWD, config.src || 'docs');
      try {
        const audit = inspectDocsContent(srcDirAbs, CWD, config);
        doctorConcerns = audit.concerns;
      } catch { /* non-fatal */ }
    }

    if (parseCache) {
      parseCache.save();
    }

    if (canUseProjectCache && projectFingerprint) {
      writeProjectBuildCache(buildCacheDir, rootOutputDir, {
        fingerprint: projectFingerprint,
        pages: allGeneratedPages.length,
        concerns: doctorConcerns,
      });
    }

    if (!options.isDev && !options.quiet) {
      flushNormaliserWarnings();
      TUI.success(`Build complete. Generated ${allGeneratedPages.length} pages in ${elapsed()}.`);
      if (doctorConcerns > 0) {
        TUI.warn(`Doctor: ${doctorConcerns} ${doctorConcerns === 1 ? 'concern' : 'concerns'} found - run 'docmd doctor' to inspect`);
      }
    }

    if (!opts.workerPool) {
      await workerPool.terminateAll();
    }

    const { getPluginErrors } = await import('@docmd/runtime');
    const errors = getPluginErrors();
    if (errors.length > 0) {
      // N-12: surface every plugin error in one place. Previously the
      // user saw "Build complete" and only later discovered failures when
      // a generated page was missing or a downstream tool choked on a
      // bad artifact. The summary lists every error with its plugin +
      // hook, so the operator can grep for any of them.
      if (!options.isDev && !options.quiet) {
        TUI.error('Plugin errors during build', '');
        for (const err of errors) {
          const filePart = err.filePath ? ` (${err.filePath})` : '';
          console.error(`  ${TUI.red('•')} ${err.plugin} :: ${err.hook}${filePart} — ${err.message}`);
        }
      }
      throw new Error(`Build failed: ${errors.length} plugin error(s) occurred during execution.`);
    }

    return { pages: allGeneratedPages.length, concerns: doctorConcerns };

  } catch (e: any) {
    if (!options.isDev && !options.quiet) {
      TUI.error('Build failed', e.message);
      // Show full stack trace if we are in a testing/CI environment
      if (process.env.npm_lifecycle_event === 'test' || process.env.CI) {
        console.error(e.stack);
      }
      process.exit(1);
    }
    throw e;
  } finally {
    if (!options.isDev) {
      await shutdownEngines().catch(() => {});
    }
    if (prevDocmdStrict !== undefined) {
      process.env.DOCMD_STRICT = prevDocmdStrict;
    } else {
      delete process.env.DOCMD_STRICT;
    }
  }
}
