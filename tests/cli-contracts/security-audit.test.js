/**
 * --------------------------------------------------------------------
 * docmd : Monorepo Security & Privacy Pipeline Contract (`lite-audit`)
 *
 * Verifies that `tools/security-audit.mjs` and `lite-audit.config.mjs`
 * enforce CodeQL-aligned AST checks, zero-telemetry privacy boundaries,
 * supply-chain lifecycle bans, and docmd's custom EJS `<%-` output rule.
 *
 * Run: `node tests/runner.js --only=security-audit`
 * --------------------------------------------------------------------
 */

import path from 'node:path';
import { runTestFile } from '../shared.js';
import {
  auditPackageJsonText,
  auditSourceText,
  auditWorkflowText,
  loadAuditConfig,
} from 'lite-audit';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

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
  name: 'Security & privacy static audit contract (lite-audit)',
  emoji: '🛡️',
  run: async () => {
    const cfg = await loadAuditConfig(ROOT);
    assert(Array.isArray(cfg.customRules) && cfg.customRules.length >= 1, 'LA-1: lite-audit.config.mjs loads custom docmd rules');

    // 1. CodeQL AST rules catch vulnerable code and pass remediated code
    const badComment = 'const s = raw.replace(/<!--[\\s\\S]*?-->/g, "");';
    const commentHits = auditSourceText(badComment, 'packages/parser/src/demo.ts', cfg);
    assert(commentHits.some((f) => f.ruleId === 'js/bad-tag-filter'), 'LA-2: catches HTML comment filter missing --!?>');
    assert(commentHits.some((f) => f.ruleId === 'js/incomplete-multi-character-sanitization'), 'LA-3: catches single-pass comment stripping');

    const badDouble = 'const s = html.replace(/&amp;/g, "&").replace(/&lt;/g, "<");';
    assert(
      auditSourceText(badDouble, 'packages/parser/src/demo.ts', cfg).some((f) => f.ruleId === 'js/double-escaping'),
      'LA-4: catches double HTML entity unescaping'
    );

    const badRedos = 'const slug = raw.replace(/^-+|-+$/g, "");';
    assert(
      auditSourceText(badRedos, 'packages/core/src/demo.ts', cfg).some((f) => f.ruleId === 'js/polynomial-redos'),
      'LA-5: catches unanchored trailing quantifier ReDoS'
    );

    // 2. Zero-telemetry privacy boundary: allowed in plugin-analytics, blocked in core/ui
    const beacon = 'navigator.sendBeacon("https://google-analytics.com/collect", payload);';
    assert(
      auditSourceText(beacon, 'packages/core/src/index.ts', cfg).some((f) => f.ruleId === 'privacy/telemetry-beacon'),
      'LA-6: blocks unauthorized telemetry beacon in @docmd/core'
    );
    assert(
      auditSourceText(beacon, 'packages/plugins/analytics/src/index.ts', cfg).length === 0,
      'LA-7: permits opt-in analytics code inside @docmd/plugin-analytics'
    );

    // 3. Custom docmd EJS raw output rule (`docmd/raw-ejs-output`)
    const unsafeEjs = '<div><%- untrustedUserBio %></div>';
    assert(
      auditSourceText(unsafeEjs, 'packages/ui/templates/toc.ejs', cfg).some((f) => f.ruleId === 'docmd/raw-ejs-output'),
      'LA-8: catches unescaped <%- output in EJS templates'
    );
    const safeEjs = '<div><%- renderIcon("home") %></div>';
    assert(
      auditSourceText(safeEjs, 'packages/ui/templates/toc.ejs', cfg).length === 0,
      'LA-9: allows trusted renderIcon() helper in EJS templates'
    );

    // 4. Supply-chain & GitHub Actions workflow checks
    const badPkg = JSON.stringify({ name: '@docmd/demo', scripts: { postinstall: 'node dl.js' } });
    assert(
      auditPackageJsonText(badPkg, 'packages/demo/package.json', cfg).some((f) => f.ruleId === 'supply-chain/postinstall-script'),
      'LA-10: blocks postinstall lifecycle scripts in packages/'
    );

    const badWf = 'name: CI\non: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo "${{ github.event.pull_request.title }}"\n';
    assert(
      auditWorkflowText(badWf, '.github/workflows/test.yml', cfg).some((f) => f.ruleId === 'ci/workflow-security'),
      'LA-11: catches untrusted GitHub event interpolation in workflow run: script'
    );
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; }
};
