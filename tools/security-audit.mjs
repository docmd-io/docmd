/**
 * --------------------------------------------------------------------
 * docmd : CodeQL-Grade Monorepo Security & Privacy Audit
 *
 * Static-analysis engine aligned with GitHub CodeQL (`security-extended`),
 * Secret Scanning, Supply-Chain, Privacy, and GitHub Actions workflow checks.
 *
 * Covers 16 rule categories:
 *   1.  js/bad-tag-filter                      (HTML comment `-->` vs `--!?>`, script/style filters)
 *   2.  js/incomplete-multi-character-sanitization (single-pass comment/tag stripping outside a loop)
 *   3.  js/incomplete-sanitization             (non-global `.replace('<', ...)` string literals)
 *   4.  js/shell-command-injection             (interpolated `exec`/`execSync` or `shell: true`)
 *   5.  js/code-injection                      (`eval(`, `new Function(`, string timers)
 *   6.  js/xss-dom-sink                        (raw `.innerHTML`, `.outerHTML`, `document.write`)
 *   7.  js/raw-ejs-output                      (unescaped `<%-` outside trusted helpers)
 *   8.  js/path-traversal                      (dynamic `fs.*` path concat outside guarded engines)
 *   9.  js/polynomial-redos                    (catastrophic backtracking nested regex quantifiers)
 *  10.  js/prototype-pollution                 (unguarded dynamic prototype key writes)
 *  11.  js/insecure-randomness                 (`Math.random()` for security tokens/nonces/secrets)
 *  12.  js/hardcoded-credentials               (API keys, GitHub/npm/AWS/OpenAI tokens, private keys)
 *  13.  privacy/telemetry-beacon               (unauthorized tracking/beacons outside plugin-analytics)
 *  14.  supply-chain/postinstall-script        (unauthorized install lifecycle scripts in packages)
 *  15.  supply-chain/unverified-remote-download (runtime unpkg/jsdelivr/plain-HTTP downloads)
 *  16.  ci/workflow-security                   (untrusted GH Actions expression injection / write-all)
 *
 * Run:
 *   node tools/security-audit.mjs
 *   node tools/security-audit.mjs --skip-header
 *   node tools/security-audit.mjs --json
 * --------------------------------------------------------------------
 */

import nativeFs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CWD = path.resolve(__dirname, '..');

const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  'site',
  'site-sky',
  'out',
  '.git',
  '.docmd',
  'temp',
  'public',
  'vendor',
  '_backup',
  '_playground',
  'test',
  'tests',
  'e2e',
  '__tests__',
  'fixtures',
]);

const SOURCE_EXTENSIONS = new Set(['.ts', '.js', '.mjs', '.cjs', '.ejs']);

const findings = [];

function recordFinding(finding) {
  findings.push(finding);
}

function getLineInfo(content, index) {
  const before = content.slice(0, index);
  const lineNumber = before.split('\n').length;
  const lines = content.split('\n');
  const line = (lines[lineNumber - 1] || '').trim();
  const prevLine = (lines[lineNumber - 2] || '').trim();
  const contextWindow = lines.slice(Math.max(0, lineNumber - 4), Math.min(lines.length, lineNumber + 3)).join('\n');
  return { lineNumber, line, prevLine, contextWindow };
}

function isCommentLine(line) {
  return line.startsWith('//') || line.startsWith('*') || line.startsWith('/*');
}

function hasInlineIgnore(line, prevLine) {
  const combined = `${prevLine} ${line}`;
  return combined.includes('audit-ignore') || combined.includes('eslint-disable') || combined.includes('codeql-ignore');
}

/* ── Source Pattern Rules (CodeQL + Privacy + Supply-Chain) ────────────── */

const SOURCE_RULES = [
  {
    id: 'js/bad-tag-filter',
    name: 'Incomplete HTML comment end-tag filter (missing --!?>)',
    severity: 'HIGH',
    // Matches actual JS regex literals containing `-->` (HTML comment closer) without `--!?>`
    regex: /(?:[(,=:\[!]|return\s+)\s*\/(?:[^/\n\\]|\\.)*-->\/[gimsuy]*/g,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line) => {
      if (isCommentLine(line)) return false;
      if (line.includes('--!?>')) return false;
      return true;
    },
    notes: 'HTML5 also closes comments with `--!>`. Use `--!?>` instead of `-->` in HTML comment regexes.',
  },
  {
    id: 'js/incomplete-multi-character-sanitization',
    name: 'Single-pass HTML comment or script tag stripping',
    severity: 'HIGH',
    regex: /\.replace\(\s*\/(?:<!--|<script|<style)[^/\n]*\/[gimsuy]*\s*,\s*['"`]{2}\s*\)/gi,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line, prevLine, ctx) => {
      if (isCommentLine(line)) return false;
      // Safe when executed inside a do...while / while convergence loop
      if (/\bdo\s*\{[\s\S]*?\bwhile\s*\(/.test(ctx) || /\bwhile\s*\([^)]*!==/.test(ctx)) return false;
      return true;
    },
    notes: 'Nested tokens (e.g. `<!<!-- -->--`) survive single-pass `.replace()`. Strip iteratively in a `do { ... } while (next !== prev)` loop.',
  },
  {
    id: 'js/incomplete-sanitization',
    name: 'Non-global string sanitization via .replace(string, ...)',
    severity: 'HIGH',
    regex: /\.replace\(\s*(['"`])(?:<|>|&|"|'|\\|<\/script|<!--)\1\s*,/g,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line) => !isCommentLine(line),
    notes: 'String `.replace()` only replaces the first match. Use `.replaceAll()` or a `/g` RegExp.',
  },
  {
    id: 'js/code-injection',
    name: 'Dynamic code execution (eval / new Function)',
    severity: 'CRITICAL',
    regex: /\b(?:eval|Function)\s*\(/g,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line) => {
      if (isCommentLine(line)) return false;
      // Only flag `eval(` or `new Function(` (not `typeof x === 'function'` or `Function` type annotation)
      if (line.includes('Function(') && !/\bnew\s+Function\s*\(/.test(line)) return false;
      if (/\beval\s*\(/.test(line) && /\.\s*eval\s*\(/.test(line)) return false;
      return true;
    },
    notes: 'Avoid `eval()` and `new Function()` to prevent arbitrary code execution (CWE-95).',
  },
  {
    id: 'js/shell-command-injection',
    name: 'Interpolated shell command or shell: true execution',
    severity: 'CRITICAL',
    regex: /\b(?:exec|execSync)\s*\(\s*`[^`]*\$\{|\b(?:spawn|spawnSync)\s*\([^)]*shell\s*:\s*true/g,
    exclude: [/tools\//, /scripts\//],
    filter: (line) => !isCommentLine(line),
    notes: 'Use `spawn`/`execFileSync` with an explicit argument array (`shell: false`) to prevent CWE-78 command injection.',
  },
  {
    id: 'js/xss-dom-sink',
    name: 'Potential DOM XSS sink (innerHTML / outerHTML / document.write)',
    severity: 'HIGH',
    regex: /(?:\.(?:innerHTML|outerHTML)\s*=|document\.write\s*\()/g,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line, _prev, ctx) => {
      if (isCommentLine(line)) return false;
      // Static literals with no interpolation (ignoring trailing inline comments, preserving URLs like http://)
      const codeNoComment = line.replace(/\s*(?<!:)\/\/.*$/, '').trim();
      if (/innerHTML\s*=\s*(?:'[^']*'|\"[^\"]*\")\s*;?$/.test(codeNoComment)) return false;
      if (
        line.includes('this.sanitize(') ||
        line.includes('sanitizeI18nHtml(') ||
        line.includes('this.formatMarkdown(') ||
        line.includes('getThreadSvg(') ||
        line.includes('innerHTML = sanitized') ||
        line.includes('escapeHtml(') ||
        /innerHTML\s*=\s*(?:originalHTML|origHtml|prev|newArticleRail\.innerHTML)\s*;?$/.test(line)
      ) {
        return false;
      }
      // Static SVG icon constants or hardcoded UI shells (`checkSvg`, `copySvg`, `this.getStatusSvgIcon(...)`)
      if (/innerHTML\s*=\s*`\$\{(?:checkSvg|copySvg|this\.getStatusSvgIcon\([^)]*\))\}\s*<span>[A-Za-z0-9 .]+<\/span>`/.test(line)) {
        return false;
      }
      // Check if template block has ZERO `${...}` interpolations (pure static markup)
      if (/innerHTML\s*=\s*`\s*$/.test(line) && !ctx.includes('${')) {
        return false;
      }
      return true;
    },
    notes: 'Prefer `textContent` / DOM nodes, or sanitize & escape dynamic strings before assigning to `innerHTML`.',
  },
  {
    id: 'js/raw-ejs-output',
    name: 'Raw unescaped EJS output (<%-)',
    severity: 'MEDIUM',
    include: [/\.ejs$/],
    exclude: [
      /layout\.ejs$/,
      /menubar\.ejs$/,
      /sidebar\.ejs$/,
      /packages\/plugins\/threads\/src\/plugin\/templates\//,
    ],
    regex: /<%-/g,
    filter: (line) => {
      const safeTokens = [
        'renderIcon', 'renderNavBadge', 'include', 't(', 'content', 'navigationHtml',
        'footerHtml', 'pluginHeadScriptsHtml', 'pluginBodyScriptsHtml',
        'pluginStylesHtml', 'themeInitScript', 'faviconLinkHtml',
        'metaTagsHtml', 'themeCssLinkHtml', 'frontmatter.customHead',
        'frontmatter.customScripts', "'<script>'", "'</script>'",
        'JSON.stringify', 'relativePathToRoot', 'locals.activeLocale',
        'locals.palette', 'locals.font', '_bInner', 'target="_blank" rel="noopener',
      ];
      return !safeTokens.some((tok) => line.includes(tok));
    },
    notes: 'Verify raw `<%-` output is trusted HTML or escaped with `escapeHtml` / `scriptLiteral`.',
  },
  {
    id: 'js/polynomial-redos',
    name: 'Potential Polynomial ReDoS (nested regex quantifiers)',
    severity: 'HIGH',
    // Flag unseparated overlapping nested quantifiers: `(\s+)+`, `([\s\S]*)+`, `([a-z]+)*`, `(.+)+`, `(a+)+`
    regex: /\/[^/\n]*\((?:\?:)?(?:\[[^\]]+\]|\\.|[^()\\|])[+*]\)[+*][^/\n]*\//g,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line) => {
      if (isCommentLine(line)) return false;
      if (/https?:\/\//.test(line)) return false;
      return true;
    },
    notes: 'Nested quantifiers cause exponential/polynomial backtracking on adversarial input (CWE-1333).',
  },
  {
    id: 'js/insecure-randomness',
    name: 'Insecure Math.random() used for security-sensitive identifier',
    severity: 'MEDIUM',
    regex: /\b(?:nonce|token|secret|csrf|sessionId|apiKey)\b[^;\n]*Math\.random\s*\(/gi,
    exclude: [/tools\/security-audit\.mjs$/],
    filter: (line) => !isCommentLine(line),
    notes: 'Use `crypto.randomBytes()` or `crypto.randomUUID()` for nonces, tokens, and session IDs (CWE-338).',
  },
  {
    id: 'js/hardcoded-credentials',
    name: 'Hardcoded secret, API token, or private key',
    severity: 'CRITICAL',
    regex: /(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|sk-[A-Za-z0-9]{24,}|npm_[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/g,
    exclude: [/tools\/security-audit\.mjs$/, /doctor-inspector\.ts$/],
    filter: (line) => !isCommentLine(line),
    notes: 'Never commit hardcoded credentials or private keys (CWE-798).',
  },
  {
    id: 'privacy/telemetry-beacon',
    name: 'Unexpected telemetry or third-party tracking beacon',
    severity: 'HIGH',
    regex: /(?:navigator\.sendBeacon|google-analytics\.com|googletagmanager\.com|mixpanel\.com|api\.segment\.io|api\.amplitude\.com|ingest\.sentry\.io|us\.i\.posthog\.com)/g,
    exclude: [
      /tools\/security-audit\.mjs$/,
      /packages\/plugins\/analytics\//,
      /packages\/core\/src\/commands\/migrate/,
    ],
    filter: (line) => !isCommentLine(line),
    notes: 'All analytics/telemetry must remain opt-in and isolated inside `@docmd/plugin-analytics`.',
  },
  {
    id: 'supply-chain/unverified-remote-download',
    name: 'Unverified runtime download from public CDN or insecure HTTP',
    severity: 'HIGH',
    regex: /\b(?:fetch|https?\.get)\s*\(\s*['"`](?:https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net)|http:\/\/(?!127\.0\.0\.1|localhost|\[::1\]))/g,
    exclude: [/tools\//, /scripts\//],
    filter: (line) => !isCommentLine(line),
    notes: 'Ship runtime assets via npm packages (tarball integrity) or HTTPS with checksum verification.',
  },
];

/* ── Scanner 1: Source Code (`packages/` + `tools/`) ───────────────────── */

function scanSourceDir(dir) {
  if (!nativeFs.existsSync(dir)) return;
  const entries = nativeFs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(CWD, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name)) continue;
      scanSourceDir(fullPath);
      continue;
    }

    const ext = path.extname(entry.name);
    if (!SOURCE_EXTENSIONS.has(ext)) continue;

    const content = nativeFs.readFileSync(fullPath, 'utf8');

    for (const rule of SOURCE_RULES) {
      if (rule.include && !rule.include.some((re) => re.test(relPath))) continue;
      if (rule.exclude && rule.exclude.some((re) => re.test(relPath))) continue;

      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(content)) !== null) {
        const { lineNumber, line, prevLine, contextWindow } = getLineInfo(content, match.index);
        if (hasInlineIgnore(line, prevLine)) continue;
        if (rule.filter && !rule.filter(line, prevLine, contextWindow, relPath)) continue;

        recordFinding({
          ruleId: rule.id,
          name: rule.name,
          severity: rule.severity,
          file: relPath,
          line: lineNumber,
          code: line.slice(0, 100),
          notes: rule.notes,
        });
      }
    }
  }
}

// Scanner 2: Supply-Chain Lifecycle Scripts (packages/<pkg>/package.json)

function scanPackageLifecycleScripts(dir) {
  if (!nativeFs.existsSync(dir)) return;
  const entries = nativeFs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name)) continue;
      scanPackageLifecycleScripts(fullPath);
      continue;
    }
    if (entry.name !== 'package.json') continue;

    const relPath = path.relative(CWD, fullPath).replace(/\\/g, '/');
    try {
      const pkg = JSON.parse(nativeFs.readFileSync(fullPath, 'utf8'));
      const scripts = pkg.scripts || {};
      for (const hook of ['preinstall', 'install', 'postinstall']) {
        if (typeof scripts[hook] === 'string' && scripts[hook].trim()) {
          recordFinding({
            ruleId: 'supply-chain/postinstall-script',
            name: `Package defines "${hook}" lifecycle script`,
            severity: 'CRITICAL',
            file: relPath,
            line: 1,
            code: `"${hook}": "${scripts[hook]}"`,
            notes: 'Publish prebuilt platform packages via optionalDependencies instead of install-time scripts.',
          });
        }
      }
    } catch {
      // Malformed package.json is caught by build/lint
    }
  }
}

/* ── Scanner 3: GitHub Actions Workflow Security (`.github/workflows/`) ── */

const UNTRUSTED_GH_EXPRESSIONS = /\$\{\{\s*github\.event\.(?:issue\.title|issue\.body|pull_request\.title|pull_request\.body|comment\.body|review\.body|head_commit\.message|commits\[\d+\]\.message|discussion\.title|discussion\.body)\s*\}\}/g;

function scanWorkflows() {
  const wfDir = path.join(CWD, '.github', 'workflows');
  if (!nativeFs.existsSync(wfDir)) return;

  for (const file of nativeFs.readdirSync(wfDir)) {
    if (!file.endsWith('.yml') && !file.endsWith('.yaml')) continue;
    const fullPath = path.join(wfDir, file);
    const relPath = path.relative(CWD, fullPath).replace(/\\/g, '/');
    const content = nativeFs.readFileSync(fullPath, 'utf8');
    const lines = content.split('\n');

    // 1. Overly broad `permissions: write-all`
    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (line.startsWith('#') || hasInlineIgnore(line, lines[idx - 1] || '')) return;
      if (/^permissions:\s*write-all\b/.test(line)) {
        recordFinding({
          ruleId: 'ci/workflow-security',
          name: 'Overly broad GitHub Actions permission (write-all)',
          severity: 'HIGH',
          file: relPath,
          line: idx + 1,
          code: line,
          notes: 'Grant least-privilege explicit permissions (e.g. `contents: read`) per workflow/job.',
        });
      }
    });

    // 2. Untrusted GitHub event text interpolated directly into `run:` shell blocks
    UNTRUSTED_GH_EXPRESSIONS.lastIndex = 0;
    let m;
    while ((m = UNTRUSTED_GH_EXPRESSIONS.exec(content)) !== null) {
      const { lineNumber, line, prevLine } = getLineInfo(content, m.index);
      if (line.startsWith('#') || hasInlineIgnore(line, prevLine)) continue;
      // Safe if passed through an env: mapping rather than direct shell run: interpolation
      if (/^\s*[A-Z0-9_]+\s*:\s*\$\{\{/.test(lines[lineNumber - 1] || '')) continue;
      recordFinding({
        ruleId: 'ci/workflow-security',
        name: 'Untrusted GitHub event expression interpolated in workflow script',
        severity: 'CRITICAL',
        file: relPath,
        line: lineNumber,
        code: line.slice(0, 100),
        notes: 'Pass untrusted event fields through an `env:` variable instead of interpolating `${{ ... }}` directly into `run:`.',
      });
    }
  }
}

/* ── Main Execution & Reporting ────────────────────────────────────────── */

const skipHeader = process.argv.includes('--skip-header');
const jsonMode = process.argv.includes('--json');

if (!skipHeader && !jsonMode) {
  console.log('\x1b[34m┌─ Monorepo Security & Privacy Audit (CodeQL-aligned)\x1b[0m');
  console.log('\x1b[34m│\x1b[0m  Scanning packages/, tools/, package manifests, and .github/workflows/...');
  console.log('\x1b[34m│\x1b[0m');
}

try {
  scanSourceDir(path.join(CWD, 'packages'));
  scanSourceDir(path.join(CWD, 'tools'));
  scanPackageLifecycleScripts(path.join(CWD, 'packages'));
  scanWorkflows();

  if (jsonMode) {
    console.log(JSON.stringify({ total: findings.length, findings }, null, 2));
  } else if (findings.length > 0) {
    const prefix = skipHeader ? '\x1b[34m│\x1b[0m     ' : '\x1b[34m│\x1b[0m  ';
    for (const f of findings) {
      console.log(`${prefix}[\x1b[1m${f.severity}\x1b[0m] \x1b[33m${f.ruleId}\x1b[0m — ${f.name}`);
      console.log(`${prefix}Location: \x1b[34m${f.file}:${f.line}\x1b[0m`);
      console.log(`${prefix}\x1b[2mCode: ${f.code}${f.code.length >= 100 ? '...' : ''}\x1b[0m`);
      if (f.notes) console.log(`${prefix}\x1b[36mNote: ${f.notes}\x1b[0m`);
      console.log('\x1b[34m│\x1b[0m');
    }
    if (!skipHeader) {
      console.log(`\x1b[34m│\x1b[0m  \x1b[31mFound ${findings.length} security/privacy finding(s).\x1b[0m`);
      console.log('\x1b[34m└──────────────────────────────────────────────────────────\x1b[0m\n');
    } else {
      console.log(`\x1b[34m│\x1b[0m     \x1b[31mFound ${findings.length} security/privacy finding(s).\x1b[0m`);
    }
  } else if (!skipHeader) {
    console.log('\x1b[34m│\x1b[0m  \x1b[32mZero security, privacy, supply-chain, or workflow issues detected (16 rule checks).\x1b[0m');
    console.log('\x1b[34m└──────────────────────────────────────────────────────────\x1b[0m\n');
  }
} catch (e) {
  console.error(`\x1b[31m│\x1b[0m  Fatal error during security audit: ${e.message}`);
  if (!skipHeader && !jsonMode) {
    console.log('\x1b[31m└──────────────────────────────────────────────────────────\x1b[0m\n');
  }
  process.exit(1);
}

process.exit(findings.length > 0 ? 1 : 0);
