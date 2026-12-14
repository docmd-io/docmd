/**
 * --------------------------------------------------------------------
 * docmd : Monorepo Security & Privacy Audit (powered by `lite-audit`)
 *
 * Programmatic wrapper around `lite-audit` + `lite-audit.config.mjs` used by
 * `pnpm verify`, `pnpm prep`, `pnpm security`, and PR review workflows.
 *
 * Modes:
 *   node tools/security-audit.mjs                Full repo scan (badges local commit/diff lines)
 *   node tools/security-audit.mjs --changed      Scan uncommitted + unpushed local commit changes
 *   node tools/security-audit.mjs --diff <ref>   Scan changes relative to <ref>
 *   node tools/security-audit.mjs --staged       Scan staged git changes (pre-commit)
 *   node tools/security-audit.mjs --pr <number>  Audit a GitHub PR in-memory via `gh pr diff`
 *   node tools/security-audit.mjs --sarif        Emit OASIS SARIF 2.1.0 report
 *   node tools/security-audit.mjs --json         Emit structured JSON report
 * --------------------------------------------------------------------
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  auditProject,
  auditSourceText,
  auditPackageJsonText,
  auditWorkflowText,
  formatJson,
  formatSarif,
  formatTerminal,
  RULE_CATALOG,
} from 'lite-audit';

export {
  auditProject,
  auditSourceText,
  auditPackageJsonText,
  auditWorkflowText,
  RULE_CATALOG,
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CWD = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    mode: 'full',
    diffRef: undefined,
    pr: undefined,
    repo: undefined,
    skipHeader: false,
    quiet: false,
    format: 'terminal',
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skip-header') opts.skipHeader = true;
    else if (a === '--quiet' || a === '-q') opts.quiet = true;
    else if (a === '--json') opts.format = 'json';
    else if (a === '--sarif') opts.format = 'sarif';
    else if (a === '--changed') opts.mode = 'changed';
    else if (a === '--staged') opts.mode = 'staged';
    else if (a === '--diff') {
      opts.mode = 'diff';
      if (argv[i + 1] && !argv[i + 1].startsWith('-')) opts.diffRef = argv[++i];
    } else if (a.startsWith('--diff=')) {
      opts.mode = 'diff';
      opts.diffRef = a.slice('--diff='.length);
    } else if (a === '--pr') {
      opts.mode = 'pr';
      opts.pr = argv[++i];
    } else if (a.startsWith('--pr=')) {
      opts.mode = 'pr';
      opts.pr = a.slice('--pr='.length);
    } else if (a === '--repo' || a === '-R') {
      opts.repo = argv[++i];
    } else if (a.startsWith('--repo=')) {
      opts.repo = a.slice('--repo='.length);
    }
  }

  return opts;
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const cli = parseArgs(process.argv.slice(2));
  const report = await auditProject({
    cwd: CWD,
    mode: cli.mode,
    diffRef: cli.diffRef,
    pr: cli.pr,
    repo: cli.repo,
  });

  if (cli.format === 'json') {
    console.log(formatJson(report));
  } else if (cli.format === 'sarif') {
    console.log(formatSarif(report));
  } else {
    const out = formatTerminal(report, {
      skipHeader: cli.skipHeader,
      quiet: cli.quiet,
    });
    if (out) console.log(out);
  }

  process.exit(report.exitCode);
}
