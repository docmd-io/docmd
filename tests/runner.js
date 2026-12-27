#!/usr/bin/env node
/**
 * --------------------------------------------------------------------
 * docmd : Categorised Parallel Test Runner
 *
 * Executes all monorepo CLI contract, parser, security, plugin, UI bridge,
 * and feature-integration suites in bounded parallel isolated child processes,
 * keeping repo-tree-sensitive suites (`build-clean-tree`) isolated at the end.
 *
 * Run:
 *   node tests/runner.js
 *   node tests/runner.js --only=exit-codes,security-audit
 *   node tests/runner.js --concurrency=6
 *   node tests/runner.js --serial
 *   node tests/runner.js --verbose
 * --------------------------------------------------------------------
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setInterval, clearInterval } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { TEST_ROOT } from './shared.js';

process.env.DOCMD_TEST = 'true';
process.env.DOCMD_NO_OPEN = 'true';
process.env.NODE_ENV = 'test';
process.env.DOCMD_TEST_ROOT = TEST_ROOT;

const __filename = fileURLToPath(import.meta.url);
const monorepoRoot = path.resolve(import.meta.dirname, '..');
const siblingDocmdSearch = path.resolve(monorepoRoot, '..', 'docmd-search');
const testPaths = [monorepoRoot, path.join(monorepoRoot, 'node_modules')];
if (fs.existsSync(siblingDocmdSearch)) {
  testPaths.push(siblingDocmdSearch);
  testPaths.push(path.join(siblingDocmdSearch, 'node_modules'));
}
process.env.DOCMD_TEST_SEARCH_PATH = testPaths.join(path.delimiter);

const ACCENT = (s) => `\x1b[38;5;39m${s}\x1b[0m`;
const CYAN = ACCENT;
const GREEN = (s) => `\x1b[32m${s}\x1b[0m`;
const RED = (s) => `\x1b[31m${s}\x1b[0m`;
const DIM = (s) => `\x1b[2m${s}\x1b[0m`;
const BOLD = (s) => `\x1b[1m${s}\x1b[0m`;

const WORKER_SENTINEL = '__DOCMD_WORKER_RESULT__:';

const args = process.argv.slice(2);
const workerFlag = args.find((a) => a.startsWith('--worker-single='));
const verbose = args.includes('--verbose') || args.includes('--full');
const serial = args.includes('--serial');

const requestedConcurrency = (() => {
  const flag = args.find((a) => a.startsWith('--concurrency='));
  if (!flag) return null;
  const n = parseInt(flag.slice('--concurrency='.length), 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
})();

const only = (() => {
  const flag = args.find((a) => a.startsWith('--only='));
  if (!flag) return null;
  return flag.slice('--only='.length).split(',').filter(Boolean);
})();

// ---------------------------------------------------------------------------
// Lazy Test Suite Manifest (workers import only their assigned suite)
// `weight` schedules heavier multi-build suites first to minimize pool tail.
// ---------------------------------------------------------------------------

const SUITE_MANIFEST = [
  // Section 1: CLI contracts
  { id: 'security-audit', name: 'Security & privacy static audit contract (lite-audit)', file: './cli-contracts/security-audit.test.js', weight: 2 },
  { id: 'exit-codes', name: 'Exit-code contract (F6, M-12)', file: './cli-contracts/exit-codes.test.js', weight: 4 },
  { id: 'plugin-add-remove', name: 'Plugin add/remove across config formats (F7, M-3)', file: './cli-contracts/plugin-add-remove.test.js', weight: 6 },
  { id: 'validate-workspace', name: 'Validate rewrite + workspace errors + init example (F8, F9, M-1)', file: './cli-contracts/validate-workspace.test.js', weight: 5 },
  { id: 'deploy', name: 'Deploy --force honours overwrite (N-2)', file: './cli-contracts/deploy.test.js', weight: 4 },
  { id: 'serve', name: 'Serve: production command, config, router, graceful shutdown', file: './cli-contracts/serve.test.js', weight: 4 },
  { id: 'serve-startup', name: 'Serve startup failures exit 1; SIGINT stops cleanly', file: './cli-contracts/serve-startup.test.js', weight: 3 },
  { id: 'serve-actions', name: 'Serve actions: config, origin allowlist, trusted identity for writes', file: './cli-contracts/serve-actions.test.js', weight: 5 },
  { id: 'serve-mcp', name: 'Serve MCP: opt-in read-only MCP over HTTP at POST /mcp', file: './cli-contracts/serve-mcp.test.js', weight: 3 },
  { id: 'skills-and-mcp', name: 'Skills & MCP: modern SKILL.md frontmatter + live docmd://skills/* resources', file: './cli-contracts/skills-and-mcp.test.js', weight: 2 },
  { id: 'docker-serve', name: 'Docker image: serve by default, /healthz health check', file: './cli-contracts/docker-serve.test.js', weight: 3 },
  { id: 'static-server', name: 'Static handler: production serving, path safety, dev wrapper', file: './cli-contracts/static-server.test.js', weight: 2 },
  { id: 'stop', name: 'Stop sends SIGTERM and waits for graceful exit (M-11)', file: './cli-contracts/stop.test.js', weight: 4 },
  { id: 'migrate', name: 'Migrate --dry-run is non-destructive (N-3)', file: './cli-contracts/migrate.test.js', weight: 7 },
  { id: 'offline-links', name: 'Offline-mode internal links work in every hosting shape', file: './cli-contracts/offline-links.test.js', weight: 5 },
  { id: 'plugin-contract', name: 'Plugin contract + public API fixes (Slice C.1 + C.2)', file: './cli-contracts/plugin-contract.test.js', weight: 6 },
  { id: 'action-dispatcher', name: 'Action dispatcher context + onServerReady', file: './cli-contracts/action-dispatcher.test.js', weight: 2 },
  { id: 'source-tools', name: 'Source tools + page shape consistency (Slice C.3)', file: './cli-contracts/source-tools.test.js', weight: 3 },
  { id: 'i18n', name: 'i18n + workspace schema fixes (Slice D: M-6, T-Z6)', file: './cli-contracts/i18n.test.js', weight: 5 },
  { id: 'llms-and-tui', name: 'llms.txt sanitisation + TUI banner options (Slice F)', file: './cli-contracts/llms-and-tui.test.js', weight: 4 },
  { id: 'plugin-assets-pipeline', name: 'Plugin asset pipeline (PAA-1..PAA-5: resolution + capability)', file: './cli-contracts/plugin-assets-pipeline.test.js', weight: 8 },
  { id: 'asset-base-url', name: 'Asset base-URL + engine-key (URL-1, URL-2)', file: './cli-contracts/asset-base-url.test.js', weight: 6 },
  { id: 'url-routing', name: 'URL Routing architecture stability (Phase 1, 2, 3)', file: './cli-contracts/url-routing.test.js', weight: 6 },
  { id: 'runtime-deps', name: 'Runtime-deps shared auto-install pipeline (RD-1..RD-CWE)', file: './cli-contracts/runtime-deps.test.js', weight: 9 },
  { id: 'project-store-and-engines', name: 'ProjectStore, cloud schema, multi-engine parity, trigger pruning, serve compression & CWV', file: './cli-contracts/project-store-and-engines.test.js', weight: 6 },
  { id: 'compiler-cache-and-bundles', name: 'Lazy CLI boot, Zero-Config inference, .docmd caches, cached MCP, lazy AI & code-split Mermaid', file: './cli-contracts/compiler-cache-and-bundles.test.js', weight: 5, serialLast: true },
  { id: 'doctor', name: 'Doctor pre-flight diagnostics & health check contract', file: './cli-contracts/doctor.test.js', weight: 4 },
  { id: 'plugin-iconify', name: 'Iconify plugin & simplified syntax contract', file: './cli-contracts/plugin-iconify.test.js', weight: 2 },
  { id: 'plugin-ai', name: 'Plugin AI contracts (flags, tools, streaming)', file: './cli-contracts/plugin-ai.test.js', weight: 2 },
  { id: 'layout-theming', name: 'Layout, theming, navigation, and SEO metadata contracts', file: './cli-contracts/layout-theming.test.js', weight: 6 },
  { id: 'engine-python', name: 'Python engine contracts (@docmd/engine-python + @docmd/api)', file: './cli-contracts/engine-python.test.js', weight: 3 },
  { id: 'variables-engine', name: 'Variables and Personalisation Engine (build-time & client-side runtime)', file: './cli-contracts/variables-engine.test.js', weight: 2 },
  { id: 'mcp-read-doc', name: 'MCP read_doc confines reads to markdown inside the source directory', file: './cli-contracts/mcp-read-doc.test.js', weight: 4 },
  { id: 'page-addresses', name: 'Page addresses from file names in any script', file: './cli-contracts/page-addresses.test.js', weight: 2 },
  { id: 'gitignore-scope', name: 'Gitignore and exclude patterns match only below their own directory', file: './cli-contracts/gitignore-scope.test.js', weight: 4 },
  { id: 'plugin-playground', name: 'Plugin Playground contracts (core auto-load, rendering, zero-overhead)', file: './cli-contracts/plugin-playground.test.js', weight: 6 },
  { id: 'plugin-mdx', name: 'Plugin MDX contracts (JSX container structures, expressions, zero-overhead)', file: './cli-contracts/plugin-mdx.test.js', weight: 4 },
  { id: 'host-flag', name: 'Dev --host flag binds the requested interface', file: './cli-contracts/host-flag.test.js', weight: 5 },
  { id: 'public-assets', name: 'Public root assets contract (zero-config, configurable paths, nested preservation)', file: './cli-contracts/public-assets.test.js', weight: 5 },
  { id: 'build-clean-tree', name: 'Build leaves the git tree clean (reproducible registry, ignored platform binaries)', file: './cli-contracts/build-clean-tree.test.js', weight: 1, serialLast: true },
  { id: 'test-root', name: 'Test fixture root is unique per run', file: './cli-contracts/test-root.test.js', weight: 2 },
  { id: 'dev-quiet-window', name: 'Dev watcher quiet window defers, not drops, a save after a rebuild', file: './cli-contracts/dev-quiet-window.test.js', weight: 3 },
  { id: 'action-host', name: 'Action host: caller, origin allowlist, rebuild, onServerReady, close', file: './cli-contracts/action-host.test.js', weight: 4 },
  { id: 'v011-features', name: 'v0.11.0 features (containers, reference layout, OpenAPI API Console, deep doctor, Cloudflare deploy)', file: './cli-contracts/v011-features.test.js', weight: 6 },

  // Section 2..8: External process suites
  { id: 'container-normaliser', name: 'Container normaliser (F1..F5)', external: true, command: process.execPath, args: ['--test', 'packages/parser/test/**/*.test.js'], weight: 4 },
  { id: 'utils', name: 'Utils (safePath, escHtml, attrEsc, jsonInject, scriptLiteral)', external: true, command: process.execPath, args: ['--test', 'packages/utils/test/**/*.test.js'], weight: 2 },
  { id: 'security', name: 'Security (Phase 1 CVE suite)', external: true, command: process.execPath, args: ['tests/security.test.js'], weight: 7 },
  { id: 'features', name: 'Feature integration (zero-config, i18n, versioning, navigation, search, workspaces)', external: true, command: process.execPath, args: ['tests/feature-integration.test.js'], weight: 10 },
  { id: 'okf-plugin', name: 'OKF plugin (Open Knowledge Format bundle generator)', external: true, command: process.execPath, args: ['./packages/plugins/okf/node_modules/tsx/dist/cli.mjs', '--test', 'packages/plugins/okf/tests/*.test.ts'], weight: 4 },
  { id: 'threads-plugin', name: 'Threads plugin (inline discussion threads)', external: true, command: process.execPath, args: ['./packages/plugins/threads/node_modules/tsx/dist/cli.mjs', '--test', 'packages/plugins/threads/tests/*.test.ts'], weight: 6 },
  { id: 'mermaid-plugin', name: 'Mermaid plugin (diagram rendering and offline bundling)', external: true, command: process.execPath, args: ['./packages/plugins/mermaid/node_modules/tsx/dist/cli.mjs', '--test', 'packages/plugins/mermaid/tests/*.test.ts'], weight: 4 },
  { id: 'ui-bridge', name: 'Browser bridge (docmd-api.js reconnect and reload-once)', external: true, command: process.execPath, args: ['--test', 'tests/ui/*.test.js'], weight: 2 },
  { id: 'llms-plugin', name: 'LLMS plugin (llms.txt / llms-full.txt / llms.json)', external: true, command: process.execPath, args: ['--test', 'packages/plugins/llms/tests/llms.test.js'], weight: 3 },
];

// ---------------------------------------------------------------------------
// Isolated Single-Suite Worker Entry (`--worker-single=<id>`)
// ---------------------------------------------------------------------------

if (workerFlag) {
  const targetId = workerFlag.slice('--worker-single='.length);
  const entry = SUITE_MANIFEST.find((s) => s.id === targetId);
  if (!entry || entry.external) {
    console.error(`Unknown worker suite: ${targetId}`);
    process.exit(2);
  }

  let passed = 0;
  let failed = 0;
  let failures = [];
  let isError = false;
  let outputBuf = '';

  const origLog = console.log;
  const origWarn = console.warn;
  const origErr = console.error;
  console.log = (...a) => { outputBuf += a.join(' ') + '\n'; };
  console.warn = (...a) => { outputBuf += a.join(' ') + '\n'; };
  console.error = (...a) => { outputBuf += a.join(' ') + '\n'; };

  try {
    const mod = await import(entry.file);
    await mod.test.run();
    passed = mod.results?.passed ?? 0;
    failed = mod.results?.failed ?? 0;
    failures = mod.results?.failures || [];
  } catch (e) {
    isError = true;
    failed += 1;
    failures.push(e.stack || e.message);
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origErr;
  }

  if (outputBuf) process.stdout.write(outputBuf);
  process.stdout.write(`\n${WORKER_SENTINEL}${JSON.stringify({ passed, failed, failures, isError })}\n`);
  process.exit(failed > 0 || isError ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Coordinator Mode (Bounded Parallel Worker Pool)
// ---------------------------------------------------------------------------

const selectedSuites = SUITE_MANIFEST.filter((s) => !only || only.includes(s.id));

const defaultConcurrency = Math.min(6, Math.max(2, os.cpus().length - 2));
const concurrency =
  serial || selectedSuites.length <= 1
    ? 1
    : (requestedConcurrency || defaultConcurrency);

const isTTY = Boolean(process.stdout.isTTY);
const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

const activeNames = new Set();
let spinnerTimer = null;
let frameIdx = 0;
const suiteStartTime = Date.now();

function clearSpinnerLine() {
  if (isTTY) process.stdout.write('\r\x1b[2K');
}

function renderPoolSpinner(completed, total) {
  if (!isTTY || activeNames.size === 0) return;
  const pct = Math.floor((completed / total) * 100);
  const prefix = `${DIM(`[${String(Math.min(completed + 1, total)).padStart(2)}/${total}]`)} ${CYAN(`(${String(pct).padStart(2)}%)`)}`;
  const spinner = CYAN(SPINNER_FRAMES[frameIdx++ % SPINNER_FRAMES.length]);
  const elapsedSec = ((Date.now() - suiteStartTime) / 1000).toFixed(1);
  const list = Array.from(activeNames);
  const label = list.length === 1
    ? list[0]
    : `${list.length} active (${list.slice(0, 2).join(', ')}${list.length > 2 ? ', …' : ''})`;
  const termWidth = process.stdout.columns || 80;
  const maxLen = Math.max(20, termWidth - 32);
  const display = label.length > maxLen ? label.slice(0, maxLen - 1) + '…' : label;
  process.stdout.write(`\r\x1b[2K${prefix}  ${spinner}  ${display}  ${DIM(`(${elapsedSec}s)`)}`);
}

function parseExternalCounts(status, output) {
  let passed = 0;
  let failed = 0;
  if (status === 0) {
    const bruteMatch = output.match(/(\d+)\s+passed,\s+(\d+)\s+failed/);
    if (bruteMatch) {
      passed = parseInt(bruteMatch[1], 10);
      failed = parseInt(bruteMatch[2], 10);
    } else {
      const passLines = output.match(/pass\s+(\d+)/g) || [];
      const failLines = output.match(/fail\s+(\d+)/g) || [];
      for (const l of passLines) {
        const v = parseInt(l.replace(/[^\d]/g, ''), 10);
        if (!isNaN(v)) passed = Math.max(passed, v);
      }
      for (const l of failLines) {
        const v = parseInt(l.replace(/[^\d]/g, ''), 10);
        if (!isNaN(v)) failed = Math.max(failed, v);
      }
    }
  } else {
    failed = 1;
  }
  return { passed, failed };
}

function executeSuiteInChild(entry) {
  const sectionStart = Date.now();
  const cmd = entry.external ? entry.command : process.execPath;
  const cmdArgs = entry.external
    ? entry.args
    : [__filename, `--worker-single=${entry.id}`];

  return new Promise((resolve) => {
    let outBuf = '';
    const child = spawn(cmd, cmdArgs, {
      cwd: monorepoRoot,
      env: {
        ...process.env,
        DOCMD_TEST: 'true',
        DOCMD_NO_OPEN: 'true',
        NODE_ENV: 'test',
        DOCMD_TEST_ROOT: TEST_ROOT,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.on('data', (c) => { outBuf += c.toString(); });
    child.stderr.on('data', (c) => { outBuf += c.toString(); });

    const finish = (status) => {
      const elapsed = Date.now() - sectionStart;

      if (!entry.external) {
        const idx = outBuf.lastIndexOf(WORKER_SENTINEL);
        if (idx !== -1) {
          const cleanOut = outBuf.slice(0, idx);
          const jsonLine = outBuf.slice(idx + WORKER_SENTINEL.length).trim().split('\n')[0];
          try {
            const parsed = JSON.parse(jsonLine);
            resolve({
              entry,
              passed: parsed.passed || 0,
              failed: parsed.failed || (status !== 0 ? 1 : 0),
              failures: parsed.failures || [],
              output: cleanOut,
              elapsed,
              isError: parsed.isError || status !== 0,
            });
            return;
          } catch {
            // Fall through to generic failure handling
          }
        }
        resolve({
          entry,
          passed: 0,
          failed: 1,
          failures: [outBuf.slice(-2000) || `Worker exited with status ${status}`],
          output: outBuf,
          elapsed,
          isError: true,
        });
        return;
      }

      const { passed, failed } = parseExternalCounts(status, outBuf);
      const isError = status !== 0 || failed > 0;
      const failures = isError ? [{ name: entry.name, output: outBuf.slice(-2000) }] : [];
      resolve({
        entry,
        passed,
        failed,
        failures,
        output: outBuf,
        elapsed,
        isError,
      });
    };

    child.on('close', (code) => finish(code ?? 0));
    child.on('error', (err) => {
      outBuf += '\n' + (err.stack || err.message);
      finish(1);
    });
  });
}

function reportTaskResult({ taskNum, total, completed, name, passed, failed, elapsed, failures, output, isError }) {
  clearSpinnerLine();
  const pct = Math.floor((completed / total) * 100);
  const tag = (failed === 0 && !isError) ? GREEN(BOLD('[ PASS ]')) : RED(BOLD('[ FAIL ]'));
  const summary = (failed === 0 && !isError)
    ? `${passed} passed`
    : `${passed} passed, ${failed} failed`;
  const timeStr = elapsed < 1000 ? `${elapsed}ms` : `${(elapsed / 1000).toFixed(1)}s`;
  console.log(`${DIM(`[${String(taskNum).padStart(2)}/${total}]`)} ${CYAN(`(${String(pct).padStart(2)}%)`)}  ${tag}  ${name}  ${DIM('•')}  ${summary}  ${DIM('(' + timeStr + ')')}`);

  if (failed > 0 || isError) {
    if (failures && failures.length > 0) {
      for (const f of failures) {
        const text = typeof f === 'string' ? f : (f.output || f.message || String(f));
        for (const l of text.split('\n').filter(Boolean).slice(-10)) {
          console.log(DIM(`       ${l}`));
        }
      }
    } else if (output) {
      for (const l of output.split('\n').filter(Boolean).slice(-10)) {
        console.log(DIM(`       ${l}`));
      }
    }
  } else if (verbose && output) {
    console.log(DIM(output));
  }
}

let totalPassed = 0;
let totalFailed = 0;
const allFailures = [];

console.log('');
console.log(CYAN(BOLD('Categorised test suite')));
console.log(
  DIM(
    `  ${selectedSuites.length} test file${selectedSuites.length === 1 ? '' : 's'} • ${concurrency > 1 ? `${concurrency} parallel workers` : 'serial'} • ${new Date().toISOString().slice(0, 10)}`
  )
);
console.log('');

(async function main() {
  const totalTasks = selectedSuites.length;
  let completed = 0;

  const parallelSuites = selectedSuites
    .filter((s) => !s.serialLast)
    .sort((a, b) => (concurrency > 1 ? (b.weight || 1) - (a.weight || 1) : 0));
  const serialLastSuites = selectedSuites.filter((s) => s.serialLast);

  if (isTTY && totalTasks > 0) {
    spinnerTimer = setInterval(() => renderPoolSpinner(completed, totalTasks), 80);
  }

  const recordCompletion = (res) => {
    completed++;
    totalPassed += res.passed;
    totalFailed += res.failed;
    for (const f of res.failures) {
      allFailures.push(typeof f === 'string' ? { name: res.entry.name, output: f } : f);
    }
    reportTaskResult({
      taskNum: completed,
      total: totalTasks,
      completed,
      name: res.entry.name,
      passed: res.passed,
      failed: res.failed,
      elapsed: res.elapsed,
      failures: res.failures,
      output: res.output,
      isError: res.isError,
    });
    renderPoolSpinner(completed, totalTasks);
  };

  let cursor = 0;
  const runWorker = async () => {
    while (cursor < parallelSuites.length) {
      const suite = parallelSuites[cursor++];
      activeNames.add(suite.id);
      renderPoolSpinner(completed, totalTasks);
      const res = await executeSuiteInChild(suite);
      activeNames.delete(suite.id);
      recordCompletion(res);
    }
  };

  const workerCount = Math.min(concurrency, parallelSuites.length);
  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }

  for (const suite of serialLastSuites) {
    activeNames.add(suite.id);
    renderPoolSpinner(completed, totalTasks);
    const res = await executeSuiteInChild(suite);
    activeNames.delete(suite.id);
    recordCompletion(res);
  }

  if (spinnerTimer) clearInterval(spinnerTimer);
  clearSpinnerLine();

  const totalMs = Date.now() - suiteStartTime;
  const totalSec = totalMs < 1000 ? `${totalMs}ms` : `${(totalMs / 1000).toFixed(1)}s`;
  console.log('');
  const summaryColor = totalFailed > 0 ? RED : GREEN;
  console.log(summaryColor(BOLD(`Test summary: ${totalPassed} passed, ${totalFailed} failed across ${selectedSuites.length} files`)));
  console.log(DIM(`Total time: ${totalSec}`));

  if (allFailures.length > 0) {
    console.log('');
    console.log(RED('Failures:'));
    for (const f of allFailures) {
      console.log(RED(`  - ${f.name}`));
      if (f.output) {
        const lines = f.output.split('\n').filter(Boolean);
        const failLines = lines.filter((l) => l.includes('❌') || l.includes('FAIL') || l.includes('Error'));
        const snippet = (failLines.length > 0 ? failLines : lines.slice(-15)).join('\n');
        console.log(DIM(snippet));
      }
    }
  }
  console.log('');

  process.exit(totalFailed > 0 ? 1 : 0);
})();
