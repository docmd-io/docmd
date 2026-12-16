import { defineConfig, defineRule } from 'lite-audit';

const SAFE_DOCMD_EJS_TOKENS = [
  'renderIcon',
  'renderNavBadge',
  'renderTagBadge',
  'include',
  't(',
  'content',
  'navigationHtml',
  'footerHtml',
  'pluginHeadScriptsHtml',
  'pluginBodyScriptsHtml',
  'pluginStylesHtml',
  'themeInitScript',
  'faviconLinkHtml',
  'metaTagsHtml',
  'themeCssLinkHtml',
  'frontmatter.customHead',
  'frontmatter.customScripts',
  "'<script>'",
  "'</script>'",
  'JSON.stringify',
  'relativePathToRoot',
  'locals.activeLocale',
  'locals.palette',
  'locals.font',
  '_bInner',
  'target="_blank" rel="noopener',
];

const docmdRawEjsRule = defineRule({
  id: 'docmd/raw-ejs-output',
  name: 'Raw unescaped EJS output (<%-)',
  severity: 'MEDIUM',
  cwe: 'CWE-79',
  include: ['.ejs'],
  exclude: [
    /(?:^|\/)(?:layout|menubar|sidebar)\.ejs$/,
    'packages/plugins/threads/src/plugin/templates/',
  ],
  pattern: /<%-/g,
  filter: ({ line }) => {
    if (line.startsWith('<%#')) return false;
    return !SAFE_DOCMD_EJS_TOKENS.some((tok) => line.includes(tok));
  },
  fix: 'Verify raw `<%-` output is trusted HTML or escape with `escapeHtml` / `scriptLiteral`.',
});

export default defineConfig({
  include: ['packages', 'tools', 'tests'],
  allowedTelemetryPaths: [
    'packages/plugins/analytics/',
    'packages/core/src/commands/migrate',
    'tests/',
  ],
  ruleOverrides: {
    'js/hardcoded-credentials': {
      // Intentional secret-detection regex definitions and synthetic secret-scanner test fixtures
      exclude: [
        'packages/core/src/commands/doctor-inspector.ts',
        'tests/cli-contracts/doctor.test.js',
        'tests/cli-contracts/v011-features.test.js',
      ],
    },
    'supply-chain/unverified-remote-download': {
      exclude: ['tests/', 'tools/'],
    },
  },
  customRules: [docmdRawEjsRule],
});
