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

import http from 'http';
import nativeFs from 'node:fs';
import path from 'path';
import { fsUtils as fs, WorkerPool, FileSignatureTracker } from '@docmd/utils';
import { createOriginVerify } from '../utils/ws-origin-guard.js';
import { createActionHost, type ActionHost } from '../server/action-host.js';
import { TUI } from '@docmd/api';
import { buildSite } from './build.js';
import { createQuietWindow } from './dev-quiet-window.js';
import { loadConfig, serializeConfigForWorker } from '../utils/config-loader.js';
import { createRequire } from 'module';
import { wasWrittenByRpc } from '@docmd/api';
import {
  formatPathForDisplay, getNetworkIp, serveStatic, findAvailablePort, openBrowser,
} from '../utils/dev-utils.js';
import { fileURLToPath } from 'node:url';

// `path.dirname(new URL(import.meta.url).pathname)` returns `/C:/...` on
// Windows (URL.pathname keeps the leading slash and the drive letter),
// which then breaks every subsequent fs.existsSync that derives from it.
// `fileURLToPath` decodes the URL correctly per-platform.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

// Main Dev Function
export async function startDevServer(configPathOption: string, opts: any = {}) {
  const options = {
    preserve: opts.preserve || false,
    port: opts.port || undefined,
    host: opts.host || undefined,
    noOpen: opts.noOpen || false,
  };

  // ── Multi-Project (Workspace) Detection ──────────────────────────
  if (!process.env.DOCMD_PROJECT_OUT) {
    const { detectWorkspace, devWorkspace } = await import('../engine/workspace.js');
    const workspaceConfig = await detectWorkspace(configPathOption);
    if (workspaceConfig) {
      await devWorkspace(workspaceConfig, options);
      return;
    }
  }

  let config;
  try {
    config = await loadConfig(configPathOption, { isDev: true, quiet: true });
  } catch (e) {
    if (e.silent) {
      process.exit(0); // Exit gracefully if it's a known non-project folder error
    }
    // Config validation errors already print their details - exit cleanly
    if (e.message === 'Invalid configuration file.' || e.message?.startsWith('Error parsing config')) {
      TUI.error('Build failed', e.message);
      process.exit(1);
    }
    throw e;
  }
  const CWD = process.cwd();

  // Config Fallback Logic
  const actualConfigPath = config._resolvedPath || path.resolve(CWD, configPathOption);

  const resolveConfigPaths = (currentConfig) => ({
    outputDir: path.resolve(CWD, currentConfig.out),
    srcDirToWatch: path.resolve(CWD, currentConfig.src),
    configFileToWatch: actualConfigPath,
    userAssetsDir: path.resolve(CWD, 'assets'),
  });

  let paths = resolveConfigPaths(config);

  // Create Server - uses a mutable reference so config restarts update the output dir
  const state = { outputDir: paths.outputDir };
  const server = http.createServer((req, res) => serveStatic(req, res, state.outputDir));
  let host: ActionHost | undefined;

  function broadcastReload() {
    host?.broadcastReload();
  }

  // ── Initial Build ────────────────────────────────────
  const initialElapsed = TUI.timer();

  const rootOutputDir = path.resolve(CWD, config.out || 'site');

  let workerPool: WorkerPool;

  try {
    const workerScript = path.resolve(__dirname, '../engine/worker-parser.js');
    const workerConfig = serializeConfigForWorker(config);
    workerPool = new WorkerPool(workerScript, { config: workerConfig, cwd: CWD });
    // Clean output dir before initial build to remove stale files from previous builds.
    // Without this, files generated under old URL structures (e.g. from a different
    // auto-router behaviour) persist alongside new files and cause 404 on nav links.
    if (await fs.exists(rootOutputDir)) {
      await fs.remove(rootOutputDir);
    }
    await buildSite(configPathOption, { isDev: true, preserve: options.preserve, quiet: false, showStats: false, workerPool });
    TUI.info(`Initial build completed in ${initialElapsed()}.`);
  } catch (error: any) {
    TUI.error('Initial build failed', error.message);
  }

  // ── Watcher Setup ────────────────────────────────────
  const userAssetsDirExists = await fs.pathExists(paths.userAssetsDir);
  const configWatchPath = paths.configFileToWatch;
  const hasConfigFile = await fs.pathExists(configWatchPath);

  TUI.section('Watching', TUI.blue);
  TUI.item('Source', formatPathForDisplay(paths.srcDirToWatch, CWD), TUI.dim, TUI.blue);
  if (hasConfigFile) {
    TUI.item('Config', formatPathForDisplay(configWatchPath, CWD), TUI.dim, TUI.blue);
  }
  if (userAssetsDirExists) {
    TUI.item('Assets', formatPathForDisplay(paths.userAssetsDir, CWD), TUI.dim, TUI.blue);
  }
  TUI.footer(TUI.blue);

  const watchers: nativeFs.FSWatcher[] = [];
  let watcherBuilding = false;
  let rebuildQueued = false;

  // Every content build (watcher or plugin-requested) goes through this
  // chain, so two builds never run at once on the same output dir and worker
  // pool. A watcher change that arrives during a plugin build simply chains
  // behind it; `watcherBuilding` only collapses overlapping watcher requests.
  let buildChain: Promise<void> = Promise.resolve();
  function runDevBuild(targetFiles: string[] | undefined, reloadAfter: boolean): Promise<void> {
    const run = buildChain.then(async () => {
      await buildSite(configPathOption, {
        isDev: true,
        preserve: options.preserve,
        quiet: true,
        targetFiles,
        workerPool
      });
      contentQuietWindow.markRebuilt();
      if (reloadAfter) broadcastReload();
    });
    buildChain = run.catch(() => {});
    return run;
  }
  let rebuildTimeout: any = null;
  const pendingFiles = new Set<string>();
  let pendingFullBuild = false;
  let lastConfigRebuildAt = 0;
  // Quiet windows after a rebuild to absorb phantom fs.watch events that
  // macOS emits for newly-written nearby files. The primary guard is the
  // content-signature check (FileSignatureTracker) below — these windows
  // are just a secondary cushion.
  //   - 1000ms after a content (markdown / asset) rebuild — quick to recover
  //   - 2500ms after a full config rebuild — longer because the build
  //     cascades through every project file
  const CONTENT_QUIET_MS = 250;
  // A save inside the window is deferred to its end, not dropped.
  const contentQuietWindow = createQuietWindow({
    quietMs: CONTENT_QUIET_MS,
    now: Date.now,
    setTimer: (fn, ms) => setTimeout(fn, ms)
  });
  const CONFIG_QUIET_MS = 2500;
  // Tracks each watched file's mtime+size signature so phantom fs.watch
  // events that don't actually mutate the file are silently ignored.
  const signatureTracker = new FileSignatureTracker();

  // Resolved output dir for robust exclusion (never retrigger on build output)
  const resolvedOutputDir = path.resolve(CWD, config.out || 'site');

  let configLock = false;
  let configDebounce: any = null;
  async function reloadConfigAndRebuild(changedFilePath: string) {
    if (configLock) return;
    configLock = true;

    const baseName = path.basename(changedFilePath);
    const configElapsed = TUI.timer();
    TUI.step(`Reloading config and rebuilding due to change in: ${baseName}`, 'WAIT', TUI.blue, true);

    try {
      // Close all watchers
      watchers.forEach(w => w.close());
      watchers.length = 0;
      if (rebuildTimeout) { clearTimeout(rebuildTimeout); rebuildTimeout = null; }
      rebuildQueued = false;
      // Reload the config and swap the worker pool as a step ON the build
      // chain: any watcher or plugin build already running finishes first, and
      // none can start between the drain and the terminate.
      const swap = buildChain.then(async () => {
        config = await loadConfig(configPathOption, { isDev: true, quiet: true });
        paths = resolveConfigPaths(config);
        state.outputDir = paths.outputDir;

        if (workerPool) await workerPool.terminateAll();
        const workerScript = path.resolve(__dirname, '../engine/worker-parser.js');
        const workerConfig = serializeConfigForWorker(config);
        workerPool = new WorkerPool(workerScript, { config: workerConfig, cwd: CWD });
      });
      buildChain = swap.catch(() => {});
      await swap;

      // Full rebuild (through the shared chain, with the new pool)
      await runDevBuild(undefined, false);

      lastConfigRebuildAt = Date.now();
      // Reset the signature tracker: after a full rebuild the file
      // mtimes on disk may have shifted, and we want the next user edit
      // to be detected as a fresh change rather than filtered as a
      // phantom duplicate.
      signatureTracker.reset();
      TUI.step(`Config reloaded and rebuilt in ${configElapsed()}`, 'DONE', TUI.blue, true);

      // Re-setup watchers after the longer config quiet window so any
      // macOS phantom events from the build settle before we start
      // listening again.
      setTimeout(() => {
        setupContentWatchers();
        setupConfigWatcher();
        configLock = false;
      }, CONFIG_QUIET_MS);

      broadcastReload();
    } catch (error: any) {
      TUI.step(`Config reload: ${baseName}`, 'FAIL', TUI.blue, true);
      TUI.error('Config reload failed', error.message);

      // Re-setup watchers to continue listening. Use the same longer config
      // quiet window so phantom events fired during the failed reload
      // settle before we start listening again.
      setTimeout(() => {
        setupContentWatchers();
        setupConfigWatcher();
        configLock = false;
      }, CONFIG_QUIET_MS);
    }
  }

  function setupContentWatchers() {
    const contentPaths = [paths.srcDirToWatch];
    if (nativeFs.existsSync(paths.userAssetsDir)) contentPaths.push(paths.userAssetsDir);

    // Watch static root asset directories
    if (config.static !== false) {
      if (Array.isArray(config.static)) {
        for (const item of config.static) {
          const p = path.resolve(CWD, item);
          if (nativeFs.existsSync(p)) contentPaths.push(p);
          if (config.src && config.src !== '.') {
            const sp = path.resolve(CWD, config.src, item);
            if (nativeFs.existsSync(sp)) contentPaths.push(sp);
          }
        }
      } else {
        const defaultPublic = path.resolve(CWD, 'public');
        if (nativeFs.existsSync(defaultPublic)) contentPaths.push(defaultPublic);
        const defaultStatic = path.resolve(CWD, 'static');
        if (nativeFs.existsSync(defaultStatic)) contentPaths.push(defaultStatic);
        if (config.src && config.src !== '.') {
          const srcPublic = path.resolve(CWD, config.src, 'public');
          if (nativeFs.existsSync(srcPublic)) contentPaths.push(srcPublic);
          const srcStatic = path.resolve(CWD, config.src, 'static');
          if (nativeFs.existsSync(srcStatic)) contentPaths.push(srcStatic);
        }
      }
    }

    if (process.env.DOCMD_DEV === 'true') {
      const DOCMD_ROOT = path.resolve(__dirname, '..');
      contentPaths.push(
        path.join(DOCMD_ROOT, 'templates'),
        path.join(DOCMD_ROOT, 'assets'),
        path.join(DOCMD_ROOT, 'engine'),
        path.join(DOCMD_ROOT, 'plugins'),
        path.join(DOCMD_ROOT, 'utils')
      );
    }

    // Resolved output dir — used for robust exclusion below
    const resolvedOut = path.resolve(CWD, paths.outputDir);

    for (const watchPath of contentPaths) {
      if (!nativeFs.existsSync(watchPath)) continue;

      const watcher = nativeFs.watch(watchPath, { recursive: true }, (event, filename) => {
        if (!filename) return;
        // Post-rebuild quiet period: stale fs.watch events are deferred until
        // it passes, where the signature gate below drops the phantom ones.
        contentQuietWindow.event(path.resolve(watchPath, filename), () => handleContentEvent(watchPath, filename));
      });
      watchers.push(watcher);
    }

    function handleContentEvent(watchPath: string, filename: string) {
        if (Date.now() - lastConfigRebuildAt < CONFIG_QUIET_MS) return;

        const filePath = path.resolve(watchPath, filename);

        // Exclude build output dir (absolute path check — reliable across platforms)
        if (filePath.startsWith(resolvedOut + path.sep) || filePath === resolvedOut) return;

        // Content-signature gate: ignore phantom events that don't actually
        // mutate the file (Spotlight reindex, iCloud sync, Time Machine,
        // macOS metadata reads, etc.). This is the primary defence.
        if (!signatureTracker.hasChanged(filePath)) return;

        // Common noise exclusions
        if (
          filename.includes('.git') ||
          filename.includes('node_modules') ||
          filename.includes('.threads') ||
          filename.split(/[/\\]/).some((seg) => seg.startsWith('.')) ||
          filename.includes('.DS_Store')
        ) return;

        const isAsset = filePath.startsWith(path.resolve(paths.userAssetsDir));
        const isDocmdMarkdown = filePath.endsWith('.md') || filePath.endsWith('.markdown') || filePath.endsWith('.mdx') || filePath.endsWith('.ejs');
        const isStaticOrAsset = isAsset || !isDocmdMarkdown;
        const isConfigOrNav =
          filename.includes('navigation.json') ||
          (filename.includes('docmd.config') && !filename.includes('docmd.config-'));

        if (isConfigOrNav) {
          // Debounce config/nav reloads separately to collapse macOS multi-fire
          if (configDebounce) clearTimeout(configDebounce);
          configDebounce = setTimeout(() => {
            configDebounce = null;
            reloadConfigAndRebuild(filePath);
          }, 400);
          return;
        }

        // Debounce: wait until user stops making changes before rebuilding.
        // Each new save resets this timer, so the build only runs after
        // the last change — like Vite's approach.
        // Every file changed since the last build is a target: events deferred
        // past the quiet window arrive together, and keeping only the last
        // one would lose the others' (already consumed) signature changes.
        // Fast-path: user asset/static edits copy directly in <5ms instead of triggering a full page rebuild!
        pendingFiles.add(filePath);
        if (isStaticOrAsset && process.env.DOCMD_DEV === 'true') pendingFullBuild = true;
        if (rebuildTimeout) clearTimeout(rebuildTimeout);
        rebuildTimeout = setTimeout(() => {
          const executeBuildFn = async () => {
            if (watcherBuilding) { rebuildQueued = true; return; }

            const rebuildElapsed = TUI.timer();
            const targets = [...pendingFiles];
            const fullBuild = pendingFullBuild;
            pendingFiles.clear();
            pendingFullBuild = false;
            const label = targets.length === 1
              ? path.relative(CWD, targets[0])
              : `${targets.length} files`;
            const sp = TUI.spinner(`Rebuilding: ${label}`, TUI.blue);
            rebuildQueued = false;
            watcherBuilding = true;
            try {
              const allTargetsAreAssets = !fullBuild && targets.every((t) => !(t.endsWith('.md') || t.endsWith('.markdown') || t.endsWith('.mdx') || t.endsWith('.ejs')));
              if (allTargetsAreAssets) {
                const { prepareAssets } = await import('../engine/assets.js');
                await prepareAssets(config, paths.outputDir, { isDev: true, cwd: CWD, quiet: true });
                contentQuietWindow.markRebuilt();
              } else {
                await runDevBuild(fullBuild ? undefined : targets, false);
              }
              sp.done(`Rebuilt: ${label} in ${rebuildElapsed()}`, true);
              if (!targets.every(wasWrittenByRpc)) {
                broadcastReload();
              }
            } catch (error: any) {
              sp.fail(`Rebuild: ${label}`, true);
              TUI.error('Rebuild failed', error.message);
            } finally {
              watcherBuilding = false;
              if (rebuildQueued) executeBuildFn();
            }
          };
          executeBuildFn();
        }, 80); // 80ms Vite-tier debounce after save
    }
  }

  const setupConfigWatcher = () => {
    if (!hasConfigFile) return;
    let cfgDebounce: any = null;
    // Watch the config's parent directory, not the file directly — fs.watch
    // on a single file is the worst case on macOS and fires phantom events
    // from Spotlight / iCloud / Time Machine. Watching a directory and
    // filtering to our basename is dramatically more stable.
    const watchDir = path.dirname(configWatchPath);
    const configBaseName = path.basename(configWatchPath);

    const configWatcher = nativeFs.watch(watchDir, (event, filename) => {
      if (!filename) return;
      // Only react to our specific config file (filter out sibling writes)
      if (filename !== configBaseName) return;

      // Post-rebuild quiet period: a config reload closes+reopens
      // watchers, so any phantom events that fired during the rebuild are
      // already swallowed. This covers the brief window after reopen.
      if (Date.now() - lastConfigRebuildAt < CONFIG_QUIET_MS) return;

      // Content-signature gate: ignore phantom events that don't actually
      // mutate the file. This is the primary defence — without it, a
      // single Spotlight reindex every few seconds would trigger a full
      // site rebuild indefinitely.
      if (!signatureTracker.hasChanged(configWatchPath)) return;

      // Debounce: collapse the 3-6 rapid events macOS fires per save into one
      if (cfgDebounce) clearTimeout(cfgDebounce);
      cfgDebounce = setTimeout(() => {
        cfgDebounce = null;
        reloadConfigAndRebuild(configWatchPath);
      }, 500);
    });
    watchers.push(configWatcher);
  };

  setupContentWatchers();
  setupConfigWatcher();

  // Server Startup Logic
  const PORT = parseInt(options.port || process.env.PORT || 3000, 10);
  // Phase 1.D: default to loopback. Pass --host 0.0.0.0 to expose on LAN
  // (with the verifyClient callback below still guarding the Origin header).
  const BIND_HOST = opts.host || process.env.DOCMD_HOST || '127.0.0.1';

  function tryStartServer(port) {
    server.listen(port, BIND_HOST)
      .once('listening', async () => {
        if (BIND_HOST !== '127.0.0.1' && BIND_HOST !== '::1' && BIND_HOST !== 'localhost') {
          TUI.warn(`Dev server bound to ${BIND_HOST} (LAN). Any host able to reach this port can connect; verifyClient guards Origin.`);
        }
        // Phase 1.D: CWE-1385 CSWSH fix (N-S1). The loopback Origin guard runs
        // on every WebSocket handshake; the shared action host owns the socket,
        // the plugin dispatcher and the onDevServerReady/onServerReady hooks.
        host = await createActionHost({
          server,
          mode: 'dev',
          projectRoot: CWD,
          config,
          verifyClient: createOriginVerify(),
          getWorkerPool: () => workerPool,
          resolvePaths: [__dirname],
          rebuild: (files) => runDevBuild(files, true),
        });

        const indexHtmlPath = path.join(paths.outputDir, 'index.html');
        const networkIp = getNetworkIp();
        const localUrl = `http://127.0.0.1:${port}`;
        const networkUrl = networkIp ? `http://${networkIp}:${port}` : null;

        TUI.section('Development Server Running', TUI.green);
        TUI.item('', '', TUI.dim, TUI.green);
        TUI.item('Local Access', localUrl, TUI.bold, TUI.green);
        if (networkUrl) {
          TUI.item('Network Access', networkUrl, TUI.bold, TUI.green);
        }
        TUI.item('Serving from', formatPathForDisplay(paths.outputDir, CWD), TUI.dim, TUI.green);
        // Show engine + locale/version summary — same details build shows (N-23).
        const devDetails = TUI.extractProjectDetails(config, paths.outputDir, CWD);
        if (devDetails.engine)   TUI.item('Engine',   devDetails.engine === 'rust' ? 'rust (preview)' : devDetails.engine, TUI.dim, TUI.green);
        if (devDetails.versions) TUI.item('Versions', `${devDetails.versions.count} (${devDetails.versions.labels})`, TUI.dim, TUI.green);
        if (devDetails.locales)  TUI.item('Locales',  `${devDetails.locales.count} (${devDetails.locales.labels})`, TUI.dim, TUI.green);
        TUI.item('','', TUI.dim, TUI.green);
        TUI.footer(TUI.green);

        if (!await fs.pathExists(path.join(paths.outputDir, 'index.html'))) {
          TUI.warn('Root index.html not found. Build may be incomplete.');
        }

        // Auto-launch local IP URL in default browser
        if (!options.noOpen) {
          openBrowser(localUrl);
        }
      })
      .once('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          server.close();
          tryStartServer(port + 1);
        } else {
          TUI.error('Failed to start server', err.message);
          process.exit(1);
        }
      });
  }

  // Execution Flow
  (async () => {
    const finalPort = await findAvailablePort(PORT);
    tryStartServer(finalPort);
  })();

  let isShuttingDown = false;

  // Suppress ^C display and handle graceful shutdown
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', (data) => {
      // Ctrl+C = 0x03
      if (data[0] === 0x03) {
        process.emit('SIGINT' as any);
      }
    });
  }

  // M-11: extracted graceful-shutdown logic so both SIGINT and SIGTERM
  // run the same cleanup. Previously SIGTERM called process.exit(0)
  // directly, which bypassed the watchers / wss / server / workerPool
  // shutdown path and could leave child processes or live sockets
  // hanging.
  async function gracefulShutdown() {
    if (isShuttingDown) return;
    isShuttingDown = true;

    if (process.stdin.isTTY) process.stdin.setRawMode(false);

    TUI.success('Shutting down...\n');

    // Force exit after a shorter timeout if graceful shutdown hangs
    const forceExitTimeout = setTimeout(() => {
      process.exit(0);
    }, 500);
    forceExitTimeout.unref();

    try {
      const closures: any[] = [];
      watchers.forEach(w => closures.push(new Promise<void>(resolve => { w.close(); resolve(); })));
      if (host) closures.push(host.close());
      if (server) closures.push(new Promise(resolve => server.close(resolve)));
      if (workerPool) closures.push(workerPool.terminateAll());

      await Promise.all(closures);
      clearTimeout(forceExitTimeout);
      process.exit(0);
    } catch {
      process.exit(0);
    }
  }

  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}