#!/usr/bin/env node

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

import { parseArgs } from 'node:util';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const pkgUrl = new URL('../../package.json', import.meta.url);
const { version } = JSON.parse(readFileSync(pkgUrl, 'utf-8'));

process.stdout.on('error', (err: any) => {
  if (err?.code === 'EPIPE') process.exit(0);
});
process.stderr.on('error', (err: any) => {
  if (err?.code === 'EPIPE') process.exit(0);
});

const args = process.argv.slice(2);

const options = {
  config: { type: 'string', short: 'c' },
  strict: { type: 'boolean' },
  offline: { type: 'boolean' },
  port: { type: 'string', short: 'p' },
  host: { type: 'string' },
  'build-only': { type: 'boolean' },
  cwd: { type: 'string' },
  verbose: { type: 'boolean', short: 'V' },
  version: { type: 'boolean', short: 'v' },
  help: { type: 'boolean', short: 'h' },
  force: { type: 'boolean' },
  'no-cache': { type: 'boolean' },
  yes: { type: 'boolean', short: 'y' },
  'no-open': { type: 'boolean' },
  json: { type: 'boolean' }
} as const;

let parsed;
try {
  parsed = parseArgs({ args, options, allowPositionals: true, strict: false });
} catch (e: any) {
  console.error(`Error: ${e.message}`);
  process.exit(1);
}

const { values, positionals } = parsed;

// Handle custom working directory
if (values.cwd) {
  try {
    process.chdir(values.cwd);
  } catch (err: any) {
    console.error(`Error: Could not change directory to "${values.cwd}": ${err.message}`);
    process.exit(1);
  }
}

const command = positionals[0];

// Direct AI agent launcher shorthand: `npx @docmd/core --claude`, `--codex`, `--gemini`, etc.
const AGENT_SHORTHAND_FLAGS = new Set([
  '--claude', '--claude-code',
  '--codex', '--openai-codex',
  '--gemini', '--gemini-cli',
  '--opencode',
  '--copilot', '--github-copilot',
  '--cursor',
  '--windsurf',
  '--antigravity',
]);
const hasAgentShorthand = args.some((a) => AGENT_SHORTHAND_FLAGS.has(a));
if (hasAgentShorthand && (!command || command === 'skills' || !['init', 'build', 'dev', 'serve', 'live', 'migrate', 'deploy', 'stop', 'add', 'remove', 'doctor', 'mcp', 'validate'].includes(command))) {
  const { runSkillsCommand } = await import('@docmd/skills');
  const forwarded = command === 'skills' ? args.slice(args.indexOf('skills') + 1) : args;
  const code = await runSkillsCommand(forwarded, process.cwd());
  process.exit(code);
}

/**
 * Lightweight (<1ms) contextual site summary for the TUI header lockup.
 * Omits obvious defaults (js engine, default template, single site/locale/version)
 * so every word in the banner carries real signal.
 */
function readBannerContext(cmd: string | undefined, explicitConfig?: string): { context: string; summary?: string } {
  const cwd = process.cwd();
  const activeCmd = cmd || 'cli';
  if (activeCmd === 'live') {
    return { context: 'live', summary: 'browser editor' };
  }

  const candidates = explicitConfig
    ? [explicitConfig]
    : ['docmd.config.json', 'docmd.config.jsonc', 'docmd.config.ts', 'docmd.config.js', 'docmd.config.mjs', 'docmd.config.cjs'];

  const found = candidates.map((c) => path.resolve(cwd, c)).find((p) => existsSync(p));

  if (found && /\.jsonc?$/i.test(found)) {
    try {
      const raw = readFileSync(found, 'utf8');
      const cleaned = raw.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('"') ? m : ''));
      const cfg = JSON.parse(cleaned);
      const engineName = String(cfg.engine || 'js').toLowerCase();
      const context = engineName !== 'js' ? `${engineName} · ${activeCmd}` : activeCmd;

      const wsProjects = cfg.workspace?.projects ?? cfg.projects;
      if (wsProjects) {
        let count = 0;
        if (Array.isArray(wsProjects)) {
          count = wsProjects.reduce((acc: number, entry: any) => {
            if (entry && Array.isArray(entry.items)) return acc + entry.items.length;
            if (entry && Array.isArray(entry.projects)) return acc + entry.projects.length;
            return acc + 1;
          }, 0);
        } else if (typeof wsProjects === 'object') {
          count = Object.values(wsProjects).reduce<number>((acc, groupVal: any) => {
            return acc + (Array.isArray(groupVal) ? groupVal.length : 1);
          }, 0);
        }
        if (count > 0) {
          return { context, summary: `workspace · ${count} projects` };
        }
      }

      const tpl = String(cfg.template || cfg.theme?.template || 'default');
      const palette = cfg.theme?.palette && cfg.theme.palette !== 'default' ? String(cfg.theme.palette) : '';
      const parts: string[] = [];
      if (tpl !== 'default') {
        parts.push(palette ? `${tpl} (${palette})` : tpl);
      } else if (palette) {
        parts.push(palette);
      }
      const versionsCount = cfg.versions?.all?.length || cfg.versions?.list?.length || 0;
      const localesCount = cfg.i18n?.locales?.length || 0;
      if (versionsCount > 1) parts.push(`${versionsCount} versions`);
      if (localesCount > 1) parts.push(`${localesCount} locales`);

      if (parts.length > 0) {
        return { context, summary: parts.join(' · ') };
      }
      const siteTitle = typeof cfg.title === 'string' && cfg.title.trim() ? cfg.title.trim() : undefined;
      return { context, summary: siteTitle };
    } catch {
      // Fallback below
    }
  }

  if (found) {
    return {
      context: activeCmd,
      summary: path.basename(found)
    };
  }

  if (existsSync(path.join(cwd, 'docs')) && (activeCmd === 'dev' || activeCmd === 'build' || activeCmd === 'serve')) {
    return {
      context: activeCmd,
      summary: 'zero-config'
    };
  }

  return {
    context: activeCmd,
    summary: `node ${process.version}`
  };
}

if (values.version || (!command && args.includes('-v'))) {
  console.log(version);
  process.exit(0);
}

if (!command || values.help) {
  const { TUI } = await import('@docmd/tui');
  TUI.banner(undefined, version, readBannerContext('help', values.config));
  TUI.info(`Usage: docmd <command> [options]\n`);
  
  TUI.section('Commands');
  const cmds = [
    ['init', 'Initialize a new documentation project'],
    ['build', 'Build the static site for production'],
    ['dev', 'Start the development server'],
    ['serve', 'Build once and serve the site in production'],
    ['live', 'Launch the Live Editor'],
    ['migrate', 'Migrate from Docusaurus, MkDocs, VitePress, etc.'],
    ['deploy', 'Generate production deployment configurations'],
    ['stop', 'Kill all running background docmd dev/serve servers'],
    ['mcp', 'Run docmd as a Model Context Protocol (MCP) server'],
    ['validate', 'Validate documentation files and check for broken relative links'],
    ['add', 'Install and configure a docmd plugin'],
    ['remove', 'Remove and unconfigure a docmd plugin'],
    ['skills', 'Install or manage AI agent skills (Claude Code, Codex, Cursor, Gemini, Copilot)'],
    ['doctor', 'Pre-flight check: report broken links, configs, missing deps, and security issues (--fix)']
  ];
  cmds.forEach(([c, d]) => TUI.item(c, d, TUI.cyan));

  TUI.section('Options');
  const optsList = [
    ['-c, --config', 'Path to config (default: docmd.config.js)'],
    ['--strict', 'Fail build/validation if any referenced file or asset is missing'],
    ['-p, --port', 'Port to run server'],
    ['--host', 'Interface to bind (default 127.0.0.1; 0.0.0.0 for all)'],
    ['--offline', 'Optimise for file:// viewing'],
    ['--build-only', 'Generate dist/ without starting server'],
    ['-V, --verbose', 'Show detailed package manager logs'],
    ['-v, --version', 'Output the version number'],
    ['-h, --help', 'Display help for command'],
    ['--force', 'Overwrite existing files (use with init)'],
    ['--no-cache', 'Bypass .docmd/ incremental build cache and perform a clean rebuild'],
    ['--no-open', 'Do not auto-open browser on dev server start'],
    ['-y, --yes', 'Answer "yes" to all prompts (use with init in CI)']
  ];
  optsList.forEach(([o, d]) => TUI.item(o, d, TUI.cyan));
  
  TUI.section('Deploy Options');
  TUI.item('--docker', 'Generate Dockerfile & .dockerignore', TUI.cyan);
  TUI.item('--nginx', 'Generate production nginx.conf', TUI.cyan);
  TUI.item('--caddy', 'Generate production Caddyfile', TUI.cyan);
  TUI.item('--cloudflare', 'Generate wrangler.jsonc, _headers & _redirects', TUI.cyan);
  TUI.item('--github-pages', 'Generate GitHub Actions deploy workflow', TUI.cyan);
  TUI.item('--vercel', 'Generate vercel.json', TUI.cyan);
  TUI.item('--netlify', 'Generate netlify.toml', TUI.cyan);
  TUI.section('AI Agent Quick Launch');
  TUI.item('--claude / --codex', 'Install docmd skills and launch Claude Code or Codex CLI', TUI.cyan);
  TUI.item('--gemini / --opencode', 'Install docmd skills and launch Gemini CLI or OpenCode', TUI.cyan);
  TUI.item('--cursor / --copilot', 'Install docmd skills for Cursor, Copilot, Windsurf, or Antigravity', TUI.cyan);
  TUI.footer();
  console.log(TUI.dim(`  Tip: Using an AI coding agent? Run ${TUI.cyan('docmd skills install')} (or ${TUI.cyan('docmd --claude')}) to load docmd skills.\n`));
  
  process.exit(0);
}

if (
  values.host !== undefined &&
  (typeof values.host !== 'string' || values.host === '' || values.host.startsWith('-'))
) {
  console.error('Error: --host requires a value, e.g. --host 0.0.0.0');
  process.exit(1);
}

const VALID_COMMANDS = new Set([
  'init', 'build', 'dev', 'serve', 'live', 'migrate',
  'deploy', 'stop', 'add', 'remove', 'skills', 'doctor', 'mcp', 'validate'
]);

if (!VALID_COMMANDS.has(command)) {
  console.error(`Unknown command: ${command}`);
  console.log(`\nRun 'docmd --help' for the list of available commands.\n`);
  process.exit(1);
}

const opts = {
  config: values.config || 'docmd.config.js',
  strict: values.strict,
  offline: values.offline,
  port: values.port,
  host: values.host,
  buildOnly: values['build-only'],
  noOpen: values['no-open'],
  verbose: values.verbose,
  force: values.force,
  noCache: values['no-cache'],
  json: values.json
};

if (opts.noOpen) {
  process.env.DOCMD_NO_OPEN = 'true';
}

if (opts.strict) {
  process.env.DOCMD_STRICT = 'true';
}

if (opts.verbose) {
  process.env.DOCMD_VERBOSE = 'true';
}

// `mcp` speaks JSON-RPC over stdio: stdout must carry only protocol
// messages, so the banner is skipped there.
if (command !== 'stop' && command !== 'mcp' && !values.json) {
  const { TUI } = await import('@docmd/tui');
  TUI.banner(undefined, version, readBannerContext(command, values.config));
}

if (command === 'init') {
  const { initProject } = await import('../commands/init.js');
  initProject({ force: values.force, yes: values.yes });
} else if (command === 'build') {
  const { buildSite } = await import('../commands/build.js');
  buildSite(opts.config, { isDev: false, offline: opts.offline, verbose: opts.verbose, strict: opts.strict, noCache: opts.noCache || opts.force })
    .then(async () => {
      if (!values.json) {
        const { printSkillsTip } = await import('@docmd/skills');
        printSkillsTip(process.cwd());
      }
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
} else if (command === 'dev') {
  const { startDevServer } = await import('../commands/dev.js');
  startDevServer(opts.config, opts);
} else if (command === 'serve') {
  const { startServe } = await import('../commands/serve.js');
  startServe(opts.config, { host: values.host, port: values.port }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (command === 'live') {
  const { buildLive } = await import('../commands/live.js');
  buildLive({ serve: !opts.buildOnly, verbose: opts.verbose }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (command === 'migrate') {
  const migrateArgs = args.slice(args.indexOf('migrate') + 1);
  const { formatMigrateHelp } = await import('../commands/migrate-helpers.js');
  const migrateOptions = {
    docusaurus: { type: 'boolean' },
    mkdocs: { type: 'boolean' },
    vitepress: { type: 'boolean' },
    starlight: { type: 'boolean' },
    mintlify: { type: 'boolean' },
    gitbook: { type: 'boolean' },
    nextra: { type: 'boolean' },
    fumadocs: { type: 'boolean' },
    vocs: { type: 'boolean' },
    rspress: { type: 'boolean' },
    docsify: { type: 'boolean' },
    mdbook: { type: 'boolean' },
    hugo: { type: 'boolean' },
    readme: { type: 'boolean' },
    fern: { type: 'boolean' },
    redocly: { type: 'boolean' },
    vuepress: { type: 'boolean' },
    docus: { type: 'boolean' },
    jekyll: { type: 'boolean' },
    'github-wiki': { type: 'boolean' },
    from: { type: 'string' },
    auto: { type: 'boolean' },
    upgrade: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  } as const;

  let migrateParsed;
  try {
    migrateParsed = parseArgs({ args: migrateArgs, options: migrateOptions, allowPositionals: false });
  } catch (e: any) {
    console.log(`\nInvalid migration option: ${e.message}`);
    console.log(formatMigrateHelp());
    process.exit(1);
  }

  const mv = migrateParsed.values;
  if (mv.help) {
    console.log(formatMigrateHelp());
    process.exit(0);
  }

  const hasSource = Boolean(
    mv.docusaurus || mv.mkdocs || mv.vitepress || mv.starlight ||
    mv.mintlify || mv.gitbook || mv.nextra || mv.fumadocs ||
    mv.vocs || mv.rspress || mv.docsify || mv.mdbook ||
    mv.hugo || mv.readme || mv.fern || mv.redocly ||
    mv.vuepress || mv.docus || mv.jekyll || mv['github-wiki'] ||
    mv.from || mv.auto || mv.upgrade
  );

  if (!hasSource) {
    console.log(`\nMissing configuration: please specify a migration source.`);
    console.log(formatMigrateHelp());
    process.exit(1);
  }

  const { migrateProject } = await import('../commands/migrate.js');
  migrateProject({
    docusaurus: mv.docusaurus,
    mkdocs: mv.mkdocs,
    vitepress: mv.vitepress,
    starlight: mv.starlight,
    mintlify: mv.mintlify,
    gitbook: mv.gitbook,
    nextra: mv.nextra,
    fumadocs: mv.fumadocs,
    vocs: mv.vocs,
    rspress: mv.rspress,
    docsify: mv.docsify,
    mdbook: mv.mdbook,
    hugo: mv.hugo,
    readme: mv.readme,
    fern: mv.fern,
    redocly: mv.redocly,
    vuepress: mv.vuepress,
    docus: mv.docus,
    jekyll: mv.jekyll,
    githubWiki: mv['github-wiki'],
    from: mv.from,
    auto: mv.auto,
    upgrade: mv.upgrade,
    dryRun: mv['dry-run'] === true
  }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (command === 'deploy') {
  const deployArgs = args.slice(args.indexOf('deploy') + 1);
  const deployOptions = {
    docker: { type: 'boolean' },
    nginx: { type: 'boolean' },
    caddy: { type: 'boolean' },
    'github-pages': { type: 'boolean' },
    vercel: { type: 'boolean' },
    netlify: { type: 'boolean' },
    cloudflare: { type: 'boolean' },
    force: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  } as const;

  let deployParsed;
  try {
    deployParsed = parseArgs({ args: deployArgs, options: deployOptions, allowPositionals: false });
  } catch {
    console.log(`\nArgument needed. Please specify a deployment target.`);
    process.exit(0);
  }

  const dv = deployParsed.values;

  if (dv.help) {
    console.log(`\nUsage: docmd deploy [options]\n`);
    console.log(`Self-hosted:`);
    console.log(`  --docker          Generate Dockerfile & .dockerignore`);
    console.log(`  --nginx           Generate production nginx.conf`);
    console.log(`  --caddy           Generate production Caddyfile`);
    console.log(`\nCloud / CI:`);
    console.log(`  --cloudflare      Generate wrangler.jsonc, _headers & _redirects`);
    console.log(`  --github-pages    Generate GitHub Actions deploy workflow`);
    console.log(`  --vercel          Generate vercel.json`);
    console.log(`  --netlify         Generate netlify.toml`);
    console.log(`\nOptions:`);
    console.log(`  --force           Overwrite existing deployment files`);
    console.log(`  -h, --help        Show this help message`);
    process.exit(0);
  }

  const { initDeploy } = await import('../commands/deploy.js');
  initDeploy({
    docker: dv.docker,
    nginx: dv.nginx,
    caddy: dv.caddy,
    githubPages: dv['github-pages'],
    vercel: dv.vercel,
    netlify: dv.netlify,
    cloudflare: dv.cloudflare,
    force: dv.force,
    config: opts.config
  }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (command === 'stop') {
  const { stopServer } = await import('../commands/stop.js');
  stopServer(opts.port, opts.force);
} else if (command === 'add') {
  if (!positionals[1]) {
    console.error('Error: missing plugin name.');
    process.exit(1);
  }
  const { installPlugin } = await import('@docmd/plugin-installer');
  installPlugin(positionals[1], opts);
} else if (command === 'remove') {
  if (!positionals[1]) {
    console.error('Error: missing plugin name.');
    process.exit(1);
  }
  const { removePlugin } = await import('@docmd/plugin-installer');
  removePlugin(positionals[1], opts);
} else if (command === 'skills') {
  const skillsIdx = args.indexOf('skills');
  const skillsArgs = skillsIdx >= 0 ? args.slice(skillsIdx + 1) : [];
  const { runSkillsCommand } = await import('@docmd/skills');
  const code = await runSkillsCommand(skillsArgs, process.cwd());
  process.exit(code);
} else if (command === 'doctor') {
  const { runDoctor } = await import('../commands/doctor.js');
  const fix = values.fix === true;
  const asJson = values.json === true;
  const configPath = typeof values.config === 'string' ? values.config : undefined;
  const code = await runDoctor({ configPath, fix, json: asJson });
  if (code !== 0) process.exit(code);
} else if (command === 'mcp') {
  const { runMcpServer } = await import('../commands/mcp.js');
  runMcpServer().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (command === 'validate') {
  const { validateProject } = await import('../commands/validate.js');
  validateProject({ json: opts.json, strict: opts.strict }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}