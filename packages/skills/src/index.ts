/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/skills
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { TUI } from '@docmd/tui';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_ROOT = path.resolve(__dirname, '..');
const SKILLS_SRC_ROOT = path.join(PKG_ROOT, 'skills');

export type SkillId = 'docmd-skills' | 'docmd-writer' | 'docmd-dev';

export type AgentFlagId =
  | 'claude'
  | 'codex'
  | 'gemini'
  | 'opencode'
  | 'copilot'
  | 'cursor'
  | 'windsurf'
  | 'antigravity';

export interface AgentLaunchProfile {
  id: AgentFlagId;
  label: string;
  flags: readonly string[];
  projectDir: (cwd: string) => string;
  globalDir: (home: string) => string;
  cliBin: 'claude' | 'codex' | 'gemini' | 'opencode' | 'copilot' | null;
  installHint: string;
}

export const AGENT_PROFILES: readonly AgentLaunchProfile[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    flags: ['--claude', '--claude-code'],
    projectDir: (cwd) => path.join(cwd, '.claude', 'skills'),
    globalDir: (home) => path.join(home, '.claude', 'skills'),
    cliBin: 'claude',
    installHint: 'npm install -g @anthropic-ai/claude-code',
  },
  {
    id: 'codex',
    label: 'OpenAI Codex CLI',
    flags: ['--codex', '--openai-codex'],
    projectDir: (cwd) => path.join(cwd, '.agents', 'skills'),
    globalDir: (home) => path.join(home, '.codex', 'skills'),
    cliBin: 'codex',
    installHint: 'npm install -g @openai/codex',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    flags: ['--gemini', '--gemini-cli'],
    projectDir: (cwd) => path.join(cwd, '.gemini', 'skills'),
    globalDir: (home) => path.join(home, '.gemini', 'skills'),
    cliBin: 'gemini',
    installHint: 'npm install -g @google/gemini-cli',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    flags: ['--opencode'],
    projectDir: (cwd) => path.join(cwd, '.agents', 'skills'),
    globalDir: (home) => path.join(home, '.agents', 'skills'),
    cliBin: 'opencode',
    installHint: 'npm install -g opencode-ai',
  },
  {
    id: 'copilot',
    label: 'GitHub Copilot',
    flags: ['--copilot', '--github-copilot'],
    projectDir: (cwd) => path.join(cwd, '.github', 'skills'),
    globalDir: (home) => path.join(home, '.agents', 'skills'),
    cliBin: 'copilot',
    installHint: 'npm install -g @github/copilot',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    flags: ['--cursor'],
    projectDir: (cwd) => path.join(cwd, '.cursor', 'skills'),
    globalDir: (home) => path.join(home, '.cursor', 'skills'),
    cliBin: null,
    installHint: 'Open this folder in Cursor; skills load automatically from .cursor/skills.',
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    flags: ['--windsurf'],
    projectDir: (cwd) => path.join(cwd, '.windsurf', 'skills'),
    globalDir: (home) => path.join(home, '.codeium', 'windsurf', 'skills'),
    cliBin: null,
    installHint: 'Open this folder in Windsurf; skills load automatically from .windsurf/skills.',
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    flags: ['--antigravity'],
    projectDir: (cwd) => path.join(cwd, '.agents', 'skills'),
    globalDir: (home) => path.join(home, '.gemini', 'skills'),
    cliBin: null,
    installHint: 'Open this folder in Antigravity; skills load automatically from .agents/skills.',
  },
] as const;

export const AGENT_CLI_FLAGS: readonly string[] = AGENT_PROFILES.flatMap((p) => p.flags);

export function resolveAgentProfileFromArgs(args: readonly string[]): AgentLaunchProfile | null {
  for (const a of args) {
    for (const profile of AGENT_PROFILES) {
      if (profile.flags.includes(a)) return profile;
    }
  }
  return null;
}

function isBinaryAvailable(bin: string): boolean {
  try {
    const whichBin = process.platform === 'win32' ? 'where' : 'which';
    const res = spawnSync(whichBin, [bin], { stdio: 'pipe', shell: false });
    return res.status === 0;
  } catch {
    return false;
  }
}

export interface AgentBootstrapOptions {
  cwd: string;
  targetDir: string;
  installedSkills: readonly SkillId[];
  coreInstalled: boolean;
  packageManager: PackageManagerSpec;
}

/**
 * Build a concise, high-signal system context so an AI coding agent launched via
 * `npx docmd-skills --<agent>` starts with immediate mastery of docmd and its skills.
 */
export function buildAgentBootstrapContext(opts: AgentBootstrapOptions): string {
  const relDir = path.relative(opts.cwd, opts.targetDir) || opts.targetDir;
  const skillPaths = opts.installedSkills
    .map((id) => `${relDir}/${id}/SKILL.md`)
    .join(', ');

  const coreLine = opts.coreInstalled
    ? '- CLI status: `@docmd/core` is available in this environment (`docmd` commands are ready to run).'
    : `- CLI status: \`@docmd/core\` is NOT installed here yet. Before running docmd CLI commands, install it with \`${opts.packageManager.localCmd}\` (or run zero-install via \`npx @docmd/core <command>\`).`;

  return [
    'This session was launched with docmd: a fast, zero-framework static Markdown documentation compiler for Node.js 20+ that compiles one Markdown source into static HTML with instant SPA navigation, offline hybrid BM25 + Int8 semantic vector search, llms.txt streams, Open Knowledge Format (OKF) graphs, an interactive OpenAPI 3.x API Console, built-in blog + RSS, multi-project workspaces, 13 built-in UI locales, and a local JSON-RPC MCP server (`docmd mcp`).',
    '',
    'Active docmd Agent Skills & Rules:',
    `- Installed skills: ${skillPaths} (with detailed topic guides inside each skill's \`references/\` directory). Read the relevant \`SKILL.md\` and reference files before editing configs, containers, or pages. To refresh or install skills into another agent directory, run \`npx docmd-skills\`.`,
    coreLine,
    '- Modern config & authoring rules: Use `docmd.config.json` (or `.ts` with `defineConfig` from `@docmd/core`), top-level `"template": "default" | "classic" | "summer"`, `"theme": { "palette", "appearance", "font" }`, frontmatter `layout: doc | reference | article | landing | blank`, explicit container closers (`::: /type`) and self-closing leaves (`/:::`), and unified root `docmd.config.json` `workspace.projects`. Never invent retired keys (`siteTitle`, `theme.name`, `@docmd/themes`, `docmd.workspace.js`).',
    '- Key commands: `docmd init` (scaffold), `docmd dev` (live preview), `docmd build --strict` (production build), `docmd serve` (production server + HTTP MCP), `docmd migrate --auto` (migrate from 20+ tools), `docmd validate` (link/container check), `docmd doctor` (health + `lite-audit` security audit), `docmd mcp` (IDE MCP server), `docmd deploy` (Cloudflare, Vercel, Netlify, Docker, GitHub Pages, NGINX, Caddy).',
    '- Verification habit: After modifying configuration or documentation pages, verify with `docmd validate` and `docmd doctor` (or `docmd build --strict`).',
  ].join('\n');
}

export interface AgentLaunchArgsOptions {
  systemContext: string;
  userPrompt?: string;
  raw?: boolean;
}

/**
 * Construct safe, interactive-mode CLI arguments for each supported terminal AI agent.
 */
export function buildAgentLaunchArgs(
  profile: AgentLaunchProfile,
  opts: AgentLaunchArgsOptions
): string[] {
  if (!profile.cliBin || opts.raw) return [];

  const trimmedPrompt = opts.userPrompt?.trim() || '';
  const defaultKickoff =
    'Briefly confirm that docmd skills are loaded and ask how you can help with docmd in this workspace (scaffold a new site, migrate existing docs, write or improve pages, configure templates or plugins, or run diagnostics).';

  if (profile.cliBin === 'claude') {
    return [
      '--append-system-prompt',
      opts.systemContext,
      trimmedPrompt || defaultKickoff,
    ];
  }

  const combinedPrompt = trimmedPrompt
    ? `${opts.systemContext}\n\nDo not ask introductory questions. Proceed directly with the user's request:\n\n${trimmedPrompt}`
    : `${opts.systemContext}\n\n${defaultKickoff}`;

  if (profile.cliBin === 'gemini' || profile.cliBin === 'copilot') {
    return ['-i', combinedPrompt];
  }

  if (profile.cliBin === 'opencode') {
    return ['--prompt', combinedPrompt];
  }

  // OpenAI Codex CLI: positional prompt starts an interactive session (unlike `codex exec`)
  return [combinedPrompt];
}

export interface AgentTarget {
  id: string;
  label: string;
  dir: string;
  scope: 'project' | 'global';
  detected: boolean;
}

export interface InstallSkillsOptions {
  cwd?: string;
  targetDir?: string;
  global?: boolean;
  skills?: SkillId[];
  includeDev?: boolean;
  all?: boolean;
  quiet?: boolean;
}

export interface InstallSkillsResult {
  targets: string[];
  installedSkills: SkillId[];
  version: string;
  isDeveloperRepo: boolean;
}

export const ALL_SKILLS: readonly SkillId[] = ['docmd-skills', 'docmd-writer', 'docmd-dev'] as const;
export const USER_DEFAULT_SKILLS: readonly SkillId[] = ['docmd-skills', 'docmd-writer'] as const;

export function getSkillsPackageVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
    return pkg.version || '0.11.1';
  } catch {
    return '0.11.1';
  }
}

export interface CorePresence {
  installed: boolean;
  via: 'local' | 'monorepo' | 'global' | null;
}

/**
 * Detect whether `@docmd/core` (or a global `docmd` binary) is already available.
 */
export function detectDocmdCore(cwd: string = process.cwd()): CorePresence {
  if (isDeveloperRepo(cwd)) {
    return { installed: true, via: 'monorepo' };
  }
  if (fs.existsSync(path.join(cwd, 'node_modules', '@docmd', 'core', 'package.json'))) {
    return { installed: true, via: 'local' };
  }
  try {
    const pkgPath = path.join(cwd, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.dependencies?.['@docmd/core'] || pkg.devDependencies?.['@docmd/core']) {
        return { installed: true, via: 'local' };
      }
    }
  } catch { /* ignore */ }
  try {
    const whichBin = process.platform === 'win32' ? 'where' : 'which';
    const res = spawnSync(whichBin, ['docmd'], { stdio: 'pipe', shell: false });
    if (res.status === 0) {
      return { installed: true, via: 'global' };
    }
  } catch { /* ignore */ }
  return { installed: false, via: null };
}

export interface PackageManagerSpec {
  name: 'pnpm' | 'yarn' | 'bun' | 'npm';
  localCmd: string;
  localBin: string;
  localArgs: string[];
  globalCmd: string;
  globalBin: string;
  globalArgs: string[];
}

/**
 * Detect the active package manager from project lockfiles so install guidance matches the user's stack.
 */
export function detectPackageManager(cwd: string = process.cwd()): PackageManagerSpec {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) {
    return {
      name: 'pnpm',
      localCmd: 'pnpm add -D @docmd/core',
      localBin: 'pnpm',
      localArgs: ['add', '-D', '@docmd/core'],
      globalCmd: 'pnpm add -g @docmd/core',
      globalBin: 'pnpm',
      globalArgs: ['add', '-g', '@docmd/core'],
    };
  }
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) {
    return {
      name: 'yarn',
      localCmd: 'yarn add -D @docmd/core',
      localBin: 'yarn',
      localArgs: ['add', '-D', '@docmd/core'],
      globalCmd: 'yarn global add @docmd/core',
      globalBin: 'yarn',
      globalArgs: ['global', 'add', '@docmd/core'],
    };
  }
  if (fs.existsSync(path.join(cwd, 'bun.lock')) || fs.existsSync(path.join(cwd, 'bun.lockb'))) {
    return {
      name: 'bun',
      localCmd: 'bun add -d @docmd/core',
      localBin: 'bun',
      localArgs: ['add', '-d', '@docmd/core'],
      globalCmd: 'bun add -g @docmd/core',
      globalBin: 'bun',
      globalArgs: ['add', '-g', '@docmd/core'],
    };
  }
  return {
    name: 'npm',
    localCmd: 'npm install -D @docmd/core',
    localBin: 'npm',
    localArgs: ['install', '-D', '@docmd/core'],
    globalCmd: 'npm install -g @docmd/core',
    globalBin: 'npm',
    globalArgs: ['install', '-g', '@docmd/core'],
  };
}

export function getSkillsSourceDir(): string {
  return SKILLS_SRC_ROOT;
}

export interface BundledSkillResource {
  uri: string;
  skill: SkillId;
  reference?: string;
  name: string;
  description: string;
}

const SAFE_SKILL_REF_RE = /^[a-z0-9][a-z0-9-]*\.md$/i;

/**
 * List all bundled docmd skill and reference resources for MCP discovery.
 */
export function listBundledSkillResources(): BundledSkillResource[] {
  const resources: BundledSkillResource[] = [];
  for (const skill of ALL_SKILLS) {
    const skillDir = path.join(SKILLS_SRC_ROOT, skill);
    const skillMd = path.join(skillDir, 'SKILL.md');
    if (fs.existsSync(skillMd)) {
      resources.push({
        uri: `docmd://skills/${skill}`,
        skill,
        name: `${skill} (SKILL.md)`,
        description: `Bundled ${skill} agent skill instructions`,
      });
    }
    const refsDir = path.join(skillDir, 'references');
    if (fs.existsSync(refsDir)) {
      const files = fs.readdirSync(refsDir).filter((f) => SAFE_SKILL_REF_RE.test(f)).sort();
      for (const file of files) {
        resources.push({
          uri: `docmd://skills/${skill}/${file}`,
          skill,
          reference: file,
          name: `${skill} / ${file}`,
          description: `Reference guide ${file} for ${skill}`,
        });
      }
    }
  }
  return resources;
}

/**
 * Read a bundled SKILL.md or reference file safely with strict allowlist and path containment.
 */
export function readBundledSkill(skillId: string, refName?: string): string | null {
  if (!ALL_SKILLS.includes(skillId as SkillId)) return null;
  const skillRoot = path.resolve(SKILLS_SRC_ROOT, skillId);
  if (!skillRoot.startsWith(path.resolve(SKILLS_SRC_ROOT) + path.sep)) return null;

  if (!refName) {
    const skillFile = path.join(skillRoot, 'SKILL.md');
    return fs.existsSync(skillFile) ? fs.readFileSync(skillFile, 'utf8') : null;
  }

  if (!SAFE_SKILL_REF_RE.test(refName)) return null;
  const refsRoot = path.resolve(skillRoot, 'references');
  const target = path.resolve(refsRoot, refName);
  if (!target.startsWith(refsRoot + path.sep)) return null;
  return fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
}

/**
 * Detect whether `cwd` is the docmd monorepo itself or a docmd plugin/template package,
 * in which case `docmd-dev` should be included automatically by default.
 */
export function isDeveloperRepo(cwd: string = process.cwd()): boolean {
  try {
    const pkgPath = path.join(cwd, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const name = String(pkg.name || '');
      if (
        name === '@docmd/monorepo' ||
        name.startsWith('@docmd/plugin-') ||
        name.startsWith('@docmd/template-') ||
        name.startsWith('@docmd/engine-') ||
        pkg.docmd
      ) {
        return true;
      }
    }
    if (
      fs.existsSync(path.join(cwd, 'packages', 'core', 'src')) &&
      fs.existsSync(path.join(cwd, 'packages', 'api', 'src'))
    ) {
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

/**
 * Auto-detect AI coding agent skill directories (Claude Code, Codex, Antigravity,
 * Cursor, Gemini CLI, GitHub Copilot, Windsurf, Open Agent Skills `.agents/skills`).
 */
export function detectAgentTargets(cwd: string = process.cwd(), globalMode = false): AgentTarget[] {
  const home = os.homedir();
  const candidates: Array<{ id: string; label: string; marker: string; dir: string; scope: 'project' | 'global' }> = globalMode
    ? [
        { id: 'agents', label: 'Open Agent Skills (~/.agents)', marker: path.join(home, '.agents'), dir: path.join(home, '.agents', 'skills'), scope: 'global' },
        { id: 'claude', label: 'Claude Code (~/.claude)', marker: path.join(home, '.claude'), dir: path.join(home, '.claude', 'skills'), scope: 'global' },
        { id: 'cursor', label: 'Cursor (~/.cursor)', marker: path.join(home, '.cursor'), dir: path.join(home, '.cursor', 'skills'), scope: 'global' },
        { id: 'gemini', label: 'Gemini CLI / Antigravity (~/.gemini)', marker: path.join(home, '.gemini'), dir: path.join(home, '.gemini', 'skills'), scope: 'global' },
        { id: 'codex', label: 'Codex (~/.codex)', marker: path.join(home, '.codex'), dir: path.join(home, '.codex', 'skills'), scope: 'global' },
        { id: 'windsurf', label: 'Windsurf (~/.codeium/windsurf)', marker: path.join(home, '.codeium', 'windsurf'), dir: path.join(home, '.codeium', 'windsurf', 'skills'), scope: 'global' },
      ]
    : [
        { id: 'agents', label: 'Open Agent Skills (.agents/skills)', marker: path.join(cwd, '.agents'), dir: path.join(cwd, '.agents', 'skills'), scope: 'project' },
        { id: 'claude', label: 'Claude Code (.claude/skills)', marker: path.join(cwd, '.claude'), dir: path.join(cwd, '.claude', 'skills'), scope: 'project' },
        { id: 'cursor', label: 'Cursor (.cursor/skills)', marker: path.join(cwd, '.cursor'), dir: path.join(cwd, '.cursor', 'skills'), scope: 'project' },
        { id: 'github', label: 'GitHub Copilot (.github/skills)', marker: path.join(cwd, '.github', 'skills'), dir: path.join(cwd, '.github', 'skills'), scope: 'project' },
        { id: 'gemini', label: 'Gemini CLI (.gemini/skills)', marker: path.join(cwd, '.gemini'), dir: path.join(cwd, '.gemini', 'skills'), scope: 'project' },
        { id: 'windsurf', label: 'Windsurf (.windsurf/skills)', marker: path.join(cwd, '.windsurf'), dir: path.join(cwd, '.windsurf', 'skills'), scope: 'project' },
      ];

  return candidates.map((c) => ({
    id: c.id,
    label: c.label,
    dir: c.dir,
    scope: c.scope,
    detected: fs.existsSync(c.marker) || fs.existsSync(c.dir),
  }));
}

/**
 * Check whether any docmd skill is already installed in project-local or global agent dirs.
 */
export function getSkillsStatus(cwd: string = process.cwd()): {
  installedLocations: Array<{ target: AgentTarget; skills: SkillId[]; version: string | null }>;
  packageVersion: string;
} {
  const allTargets = [...detectAgentTargets(cwd, false), ...detectAgentTargets(cwd, true)];
  const installedLocations: Array<{ target: AgentTarget; skills: SkillId[]; version: string | null }> = [];

  for (const target of allTargets) {
    const found: SkillId[] = [];
    let version: string | null = null;
    try {
      const stampPath = path.join(target.dir, '.docmd-skills.json');
      if (fs.existsSync(stampPath)) {
        const stamp = JSON.parse(fs.readFileSync(stampPath, 'utf8'));
        if (typeof stamp?.version === 'string' && stamp.version.trim()) {
          version = stamp.version.trim();
        }
      }
    } catch { /* ignore */ }
    for (const id of ALL_SKILLS) {
      const skillMd = path.join(target.dir, id, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        found.push(id);
        if (!version) {
          try {
            const raw = fs.readFileSync(skillMd, 'utf8');
            const m = raw.match(/^\s*version:\s*["']?([^"'\n]+)["']?/m) || raw.match(/^\s*docmd:\s*["']?([^"'\n]+)["']?/m);
            if (m) version = m[1].trim();
          } catch { /* ignore */ }
        }
      }
    }
    if (found.length > 0) {
      installedLocations.push({ target, skills: found, version });
    }
  }

  return {
    installedLocations,
    packageVersion: getSkillsPackageVersion(),
  };
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Install selected docmd skills into explicit or auto-detected agent directories.
 */
export function installSkills(opts: InstallSkillsOptions = {}): InstallSkillsResult {
  const cwd = opts.cwd ? path.resolve(opts.cwd) : process.cwd();
  const devRepo = isDeveloperRepo(cwd);
  const version = getSkillsPackageVersion();

  let selectedSkills: SkillId[];
  if (opts.skills && opts.skills.length > 0) {
    selectedSkills = opts.skills;
  } else if (opts.all || opts.includeDev || devRepo) {
    selectedSkills = [...ALL_SKILLS];
  } else {
    selectedSkills = [...USER_DEFAULT_SKILLS];
  }

  let targetDirs: string[];
  if (opts.targetDir) {
    targetDirs = [path.resolve(cwd, opts.targetDir)];
  } else {
    const detected = detectAgentTargets(cwd, Boolean(opts.global)).filter((t) => t.detected);
    if (detected.length > 0) {
      targetDirs = detected.map((t) => t.dir);
    } else if (opts.global) {
      targetDirs = [path.join(os.homedir(), '.agents', 'skills')];
    } else {
      // Open Agent Skills standard (.agents/skills) works across Codex, Antigravity, Gemini CLI, Cursor, Copilot, Claude
      targetDirs = [path.join(cwd, '.agents', 'skills')];
    }
  }

  for (const dir of targetDirs) {
    fs.mkdirSync(dir, { recursive: true });
    for (const skillId of selectedSkills) {
      const srcDir = path.join(SKILLS_SRC_ROOT, skillId);
      if (!fs.existsSync(srcDir)) continue;
      const destDir = path.join(dir, skillId);
      fs.rmSync(destDir, { recursive: true, force: true });
      copyDirRecursive(srcDir, destDir);
    }
    try {
      fs.writeFileSync(
        path.join(dir, '.docmd-skills.json'),
        JSON.stringify({ version, skills: selectedSkills }, null, 2) + '\n',
        'utf8'
      );
    } catch { /* non-fatal */ }
  }

  return {
    targets: targetDirs,
    installedSkills: selectedSkills,
    version,
    isDeveloperRepo: devRepo,
  };
}

/**
 * Remove installed docmd skills from explicit or detected directories.
 */
export function removeSkills(opts: { cwd?: string; targetDir?: string; global?: boolean } = {}): string[] {
  const cwd = opts.cwd ? path.resolve(opts.cwd) : process.cwd();
  const dirs = opts.targetDir
    ? [path.resolve(cwd, opts.targetDir)]
    : detectAgentTargets(cwd, Boolean(opts.global)).map((t) => t.dir);

  const removedFrom: string[] = [];
  for (const dir of dirs) {
    let removedAny = false;
    for (const skillId of ALL_SKILLS) {
      const dest = path.join(dir, skillId);
      if (fs.existsSync(dest)) {
        fs.rmSync(dest, { recursive: true, force: true });
        removedAny = true;
      }
    }
    if (removedAny) {
      try {
        fs.rmSync(path.join(dir, '.docmd-skills.json'), { force: true });
      } catch { /* non-fatal */ }
      removedFrom.push(dir);
    }
  }
  return removedFrom;
}

/**
 * Emit a concise one-line tip for humans and AI coding agents when docmd skills
 * are not yet installed in the workspace or global agent directory.
 */
export function printSkillsTip(cwd: string = process.cwd()): void {
  if (
    process.env.DOCMD_NO_TIPS === '1' ||
    process.env.DOCMD_NO_BANNER === '1' ||
    Boolean(process.env.NO_COLOR)
  ) {
    return;
  }
  try {
    const status = getSkillsStatus(cwd);
    if (status.installedLocations.length === 0) {
      console.log(
        TUI.dim(`  Tip: Using an AI coding agent? Run ${TUI.cyan('docmd skills install')} to load docmd skills (or connect via ${TUI.cyan('docmd mcp')}).`)
      );
    }
  } catch { /* non-fatal */ }
}

export async function runSkillsCommand(args: string[] = [], cwd: string = process.cwd()): Promise<number> {
  const flags = new Set<string>();
  const positional: string[] = [];
  let targetDir: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--target' || a === '-t' || a === '--dir') {
      targetDir = args[++i];
    } else if (a.startsWith('--target=')) {
      targetDir = a.slice('--target='.length);
    } else if (a.startsWith('-')) {
      flags.add(a);
    } else {
      positional.push(a);
    }
  }

  const sub = positional[0] || 'install';
  const agentProfile = resolveAgentProfileFromArgs(args);

  if (flags.has('-h') || flags.has('--help') || sub === 'help') {
    console.log(`
  docmd skills  -  AI Agent Skills Manager (v${getSkillsPackageVersion()})

  Usage:
    docmd skills install [dir]          Auto-detect AI agents and install skills
    docmd skills --claude [prompt]      Install skills for Claude Code and launch \`claude\`
    docmd skills --codex [prompt]       Install skills for Codex CLI and launch \`codex\`
    docmd skills --gemini [prompt]      Install skills for Gemini CLI and launch \`gemini\`
    docmd skills --opencode [prompt]    Install skills for OpenCode and launch \`opencode\`
    docmd skills --copilot              Install skills for GitHub Copilot (.github/skills)
    docmd skills --cursor               Install skills for Cursor (.cursor/skills)
    docmd skills --windsurf             Install skills for Windsurf (.windsurf/skills)
    docmd skills --antigravity          Install skills for Antigravity (.agents/skills)
    docmd skills install --global       Install into global agent skill dirs (~/.claude, ~/.agents, etc.)
    docmd skills install --dev          Include the docmd-dev framework/plugin developer skill
    docmd skills install --all          Install all 3 skills (docmd-skills, docmd-writer, docmd-dev)
    docmd skills status                 Show detected agent directories and installed skill versions
    docmd skills remove [dir]           Remove installed docmd skills

  Launch options (with --claude / --codex / --gemini / --opencode / --copilot):
    --raw, --no-prompt                  Open a blank interactive session without a kickoff prompt
    --no-launch, --install-only         Install skills without launching the agent CLI
    --no-core-check                     Skip the @docmd/core installation check

  Shorthand filters:
    docmd skills user [dir]             Install site operator skill only (docmd-skills)
    docmd skills writer [dir]           Install technical writer skill only (docmd-writer)
    docmd skills dev [dir]              Install framework developer skill only (docmd-dev)
`);
    return 0;
  }

  if (flags.has('-v') || flags.has('--version')) {
    console.log(getSkillsPackageVersion());
    return 0;
  }

  const isGlobal = flags.has('--global') || flags.has('-g');

  if (sub === 'status') {
    const status = getSkillsStatus(cwd);
    const detected = [...detectAgentTargets(cwd, false), ...detectAgentTargets(cwd, true)].filter((t) => t.detected);
    TUI.section(`Agent Skills Status (bundled v${status.packageVersion})`);
    if (status.installedLocations.length === 0) {
      TUI.warn('No docmd skills installed yet.');
      TUI.info(`Run ${TUI.cyan('docmd skills install')} to install into detected agent directories.`);
    } else {
      for (const loc of status.installedLocations) {
        TUI.item(loc.target.label, `${loc.skills.join(', ')} (${loc.version || 'unknown'})`, TUI.bold, TUI.green);
      }
    }
    if (detected.length > 0) {
      console.log(TUI.dim(`  Detected agent environments: ${detected.map((d) => d.id).join(', ')}`));
    }
    TUI.footer();
    return 0;
  }

  if (sub === 'remove' || sub === 'uninstall' || sub === 'rm') {
    const explicitDir = targetDir || positional[1];
    const removed = removeSkills({ cwd, targetDir: explicitDir, global: isGlobal });
    if (removed.length === 0) {
      TUI.info('No installed docmd skills found to remove.');
    } else {
      for (const dir of removed) {
        TUI.success(`Removed docmd skills from ${dir}`);
      }
    }
    return 0;
  }

  // Install / update (supports `install`, `update`, `user`, `site`, `writer`, `dev`, agent flags, or direct `<dir>`)
  let skills: SkillId[] | undefined;
  let explicitDir = targetDir;
  let agentPrompt: string | undefined;

  if (agentProfile) {
    if (sub === 'user' || sub === 'site') {
      skills = ['docmd-skills'];
      agentPrompt = positional.slice(1).join(' ').trim() || undefined;
    } else if (sub === 'writer') {
      skills = ['docmd-writer'];
      agentPrompt = positional.slice(1).join(' ').trim() || undefined;
    } else if (sub === 'dev') {
      skills = ['docmd-dev'];
      agentPrompt = positional.slice(1).join(' ').trim() || undefined;
    } else if (sub === 'install' || sub === 'update' || sub === 'sync') {
      agentPrompt = positional.slice(1).join(' ').trim() || undefined;
    } else if (positional.length > 0) {
      agentPrompt = positional.join(' ').trim() || undefined;
    }
    if (!explicitDir) {
      explicitDir = isGlobal ? agentProfile.globalDir(os.homedir()) : agentProfile.projectDir(cwd);
    }
  } else if (sub === 'user' || sub === 'site') {
    skills = ['docmd-skills'];
    explicitDir = explicitDir || positional[1];
  } else if (sub === 'writer') {
    skills = ['docmd-writer'];
    explicitDir = explicitDir || positional[1];
  } else if (sub === 'dev') {
    skills = ['docmd-dev'];
    explicitDir = explicitDir || positional[1];
  } else if (sub === 'install' || sub === 'update' || sub === 'sync') {
    explicitDir = explicitDir || positional[1];
  } else {
    // Legacy `docmd-skills <dir>` invocation
    explicitDir = explicitDir || sub;
  }

  const result = installSkills({
    cwd,
    targetDir: explicitDir,
    global: isGlobal,
    skills,
    includeDev: flags.has('--dev'),
    all: flags.has('--all'),
  });

  TUI.section(`AI Agent Skills Installed (v${result.version})`);
  TUI.item('Skills', result.installedSkills.join(', '), TUI.bold, TUI.cyan);
  for (const t of result.targets) {
    TUI.item('Target', path.relative(cwd, t) || t, TUI.dim, TUI.green);
  }
  if (!result.installedSkills.includes('docmd-dev')) {
    console.log(TUI.dim(`  Building a docmd plugin or template? Add developer skills with ${TUI.cyan('docmd skills install --dev')}.`));
  }
  TUI.footer();

  // Seamless bootstrap check: when invoked standalone (for example via `npx docmd-skills`)
  // before `@docmd/core` is installed, guide humans/agents cleanly without blocking non-TTY CLIs.
  const core = detectDocmdCore(cwd);
  const pm = detectPackageManager(cwd);
  if (!flags.has('--no-core-check') && !core.installed) {
    const hasPkgJson = fs.existsSync(path.join(cwd, 'package.json'));
    const preferredCmd = hasPkgJson ? pm.localCmd : pm.globalCmd;
    const preferredBin = hasPkgJson ? pm.localBin : pm.globalBin;
    const preferredArgs = hasPkgJson ? pm.localArgs : pm.globalArgs;
    const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI);

    TUI.info('docmd CLI (@docmd/core) is not installed here yet. Install it to run init, dev, build, validate, doctor, and mcp.');

    if (isInteractive && !agentProfile) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      try {
        const answer = (await rl.question(`  Install @docmd/core now using \`${preferredCmd}\`? [Y/n] `)).trim().toLowerCase();
        if (answer === '' || answer === 'y' || answer === 'yes') {
          const installRes = spawnSync(preferredBin, preferredArgs, { cwd, stdio: 'inherit', shell: false });
          if (installRes.status === 0) {
            TUI.success('Installed @docmd/core. Re-run your planned docmd command and everything is connected.');
          } else {
            TUI.warn(`Could not install @docmd/core automatically. Run \`${preferredCmd}\` manually, then re-run your task.`);
          }
        } else {
          console.log(TUI.dim(`  Install anytime with: ${TUI.cyan(pm.localCmd)} (or ${TUI.cyan('npx @docmd/core init')}).`));
        }
      } finally {
        rl.close();
      }
    } else {
      console.log(TUI.dim(`  Install locally:  ${TUI.cyan(pm.localCmd)}`));
      console.log(TUI.dim(`  Install globally: ${TUI.cyan(pm.globalCmd)}`));
      console.log(TUI.dim(`  Or zero-install:  ${TUI.cyan('npx @docmd/core init')}`));
      if (!agentProfile) {
        console.log(TUI.dim('  Once installed, re-run your planned task and all docmd commands and MCP tools will connect automatically.'));
      }
    }
  }

  // Launch the requested CLI agent directly with the freshly installed docmd skills
  if (agentProfile) {
    const skipLaunch = flags.has('--no-launch') || flags.has('--install-only');
    if (!agentProfile.cliBin) {
      TUI.info(`${agentProfile.label} ready. ${agentProfile.installHint}`);
      return 0;
    }

    const canLaunchInteractively = Boolean(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI);
    if (skipLaunch || !canLaunchInteractively) {
      const cmdHint = agentPrompt ? `${agentProfile.cliBin} ${JSON.stringify(agentPrompt)}` : agentProfile.cliBin;
      TUI.info(`${agentProfile.label} skills are ready. Launch with: ${TUI.cyan(cmdHint)}`);
      return 0;
    }

    if (!isBinaryAvailable(agentProfile.cliBin)) {
      TUI.warn(`${agentProfile.label} CLI (\`${agentProfile.cliBin}\`) was not found on your PATH.`);
      console.log(TUI.dim(`  Install it with: ${TUI.cyan(agentProfile.installHint)}`));
      console.log(TUI.dim(`  Then run ${TUI.cyan(agentProfile.cliBin)} in this directory - your docmd skills are already loaded.`));
      return 0;
    }

    const isRaw = flags.has('--raw') || flags.has('--no-prompt');
    const systemContext = buildAgentBootstrapContext({
      cwd,
      targetDir: result.targets[0] || agentProfile.projectDir(cwd),
      installedSkills: result.installedSkills,
      coreInstalled: core.installed,
      packageManager: pm,
    });
    const launchArgs = buildAgentLaunchArgs(agentProfile, {
      systemContext,
      userPrompt: agentPrompt,
      raw: isRaw,
    });

    TUI.info(`Launching ${agentProfile.label} with docmd skills...`);
    const launched = spawnSync(agentProfile.cliBin, launchArgs, { cwd, stdio: 'inherit', shell: false });
    return typeof launched.status === 'number' ? launched.status : 0;
  }

  return 0;
}
