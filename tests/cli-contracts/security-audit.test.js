/**
 * --------------------------------------------------------------------
 * docmd : Monorepo `lite-audit` Config Contract
 *
 * Verifies docmd-specific `lite-audit.config.mjs` customizations only
 * (custom `docmd/raw-ejs-output` rule and `allowedTelemetryPaths` scope).
 * Built-in CodeQL/secret/privacy/supply-chain rules are tested upstream
 * in the `lite-audit` package itself.
 *
 * Run: `node tests/runner.js --only=security-audit`
 * --------------------------------------------------------------------
 */

import path from 'node:path';
import { runTestFile } from '../shared.js';
import { auditSourceText, loadAuditConfig } from 'lite-audit';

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
  name: 'docmd lite-audit.config.mjs integration contract',
  emoji: '🛡️',
  run: async () => {
    const cfg = await loadAuditConfig(ROOT);
    assert(Array.isArray(cfg.customRules) && cfg.customRules.length >= 1, 'LA-1: lite-audit.config.mjs loads custom docmd rules');

    // 1. docmd-specific telemetry scope (`allowedTelemetryPaths`)
    const beacon = 'navigator.sendBeacon("https://google-analytics.com/collect", payload);';
    assert(
      auditSourceText(beacon, 'packages/core/src/index.ts', cfg).some((f) => f.ruleId === 'privacy/telemetry-beacon'),
      'LA-2: blocks unauthorized telemetry beacon in @docmd/core'
    );
    assert(
      auditSourceText(beacon, 'packages/plugins/analytics/src/index.ts', cfg).length === 0,
      'LA-3: permits opt-in analytics code inside @docmd/plugin-analytics'
    );

    // 2. docmd-specific custom EJS raw output rule (`docmd/raw-ejs-output`)
    const unsafeEjs = '<div><%- untrustedUserBio %></div>';
    assert(
      auditSourceText(unsafeEjs, 'packages/ui/templates/toc.ejs', cfg).some((f) => f.ruleId === 'docmd/raw-ejs-output'),
      'LA-4: catches unescaped <%- output in EJS templates'
    );
    const safeEjs = '<div><%- renderIcon("home") %></div>';
    assert(
      auditSourceText(safeEjs, 'packages/ui/templates/toc.ejs', cfg).length === 0,
      'LA-5: allows trusted renderIcon() helper in EJS templates'
    );
  }
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; }
};
