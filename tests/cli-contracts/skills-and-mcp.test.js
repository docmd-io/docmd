/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * Contract tests for modernised @docmd/skills (agentskills.io frontmatter,
 * bundled skill/reference discovery, path confinement, printSkillsTip)
 * and live docmd://skills/* MCP resources.
 *
 * Run: `node tests/runner.js --only=skills-and-mcp`
 * --------------------------------------------------------------------
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DOCMD, runTestFile, setup } from '../shared.js';
import {
  ALL_SKILLS,
  AGENT_PROFILES,
  listBundledSkillResources,
  readBundledSkill,
  getSkillsStatus,
  installSkills,
  detectDocmdCore,
  detectPackageManager,
  resolveAgentProfileFromArgs,
  buildAgentBootstrapContext,
  buildAgentLaunchArgs,
  runSkillsCommand,
} from '../../packages/skills/dist/index.js';
import { createMcpHandler } from '../../packages/core/dist/commands/mcp.js';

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
  name: 'Skills & MCP Resources',
  emoji: '🧠',
  run: async () => {
    // 1. All 3 bundled skills follow standard Agent Skills frontmatter
    const resources = listBundledSkillResources();
    assert(resources.length >= 22, `lists all 3 skills + 19 references (got ${resources.length})`);

    for (const id of ALL_SKILLS) {
      const content = readBundledSkill(id);
      assert(typeof content === 'string' && content.length > 200, `reads bundled ${id}/SKILL.md`);
      assert(content.includes(`name: ${id}`), `${id}/SKILL.md declares standard name field`);
      assert(content.includes('license: MIT'), `${id}/SKILL.md declares license field`);
      assert(content.includes('metadata:'), `${id}/SKILL.md uses standard metadata block`);
      assert(!content.includes('—'), `${id}/SKILL.md contains no em-dashes`);
    }

    // 2. Strict path confinement on readBundledSkill
    assert(readBundledSkill('../package.json') === null, 'rejects unknown skill traversal');
    assert(readBundledSkill('docmd-skills', '../../package.json') === null, 'rejects reference traversal');
    assert(readBundledSkill('docmd-skills', 'cli.md')?.includes('docmd'), 'reads valid reference cli.md');

    // 3. MCP resources/list and resources/read serve live bundled skills
    const dir = setup('skills-mcp');
    const prevCwd = process.cwd();
    process.chdir(dir);
    try {
      const handler = createMcpHandler({ readOnly: true });
      const listRes = await handler.handle({ jsonrpc: '2.0', id: 1, method: 'resources/list' });
      const listResult = listRes?.result?.resources || [];
      assert(listResult.some((r) => r.uri === 'docmd://context/skill'), 'MCP resources/list includes docmd://context/skill');
      assert(listResult.some((r) => r.uri === 'docmd://skills/docmd-skills'), 'MCP resources/list includes docmd://skills/docmd-skills');
      assert(listResult.some((r) => r.uri === 'docmd://skills/docmd-skills/cli.md'), 'MCP resources/list includes docmd://skills/docmd-skills/cli.md');

      const fallbackRes = await handler.handle({ jsonrpc: '2.0', id: 2, method: 'resources/read', params: { uri: 'docmd://context/skill' } });
      const fallbackSkill = fallbackRes?.result?.contents?.[0]?.text || '';
      assert(fallbackSkill.includes('name: docmd-skills'), 'docmd://context/skill serves live bundled docmd-skills when no local SKILL.md');
      assert(!fallbackSkill.includes('npx docmd-skills ~/.claude/skills'), 'legacy hardcoded fallback string is removed');

      const writerRes = await handler.handle({ jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: 'docmd://skills/docmd-writer' } });
      const writerSkill = writerRes?.result?.contents?.[0]?.text || '';
      assert(writerSkill.includes('name: docmd-writer'), 'docmd://skills/docmd-writer returns bundled writer skill');

      const badRead = await handler.handle({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'docmd://skills/docmd-skills/../../package.json' } });
      assert(Boolean(badRead?.error), 'MCP resources/read rejects path traversal under docmd://skills/');

      // Project-local SKILL.md still overrides docmd://context/skill
      fs.writeFileSync(path.join(dir, 'SKILL.md'), '# Local Override Skill\n', 'utf8');
      const localRes = await handler.handle({ jsonrpc: '2.0', id: 5, method: 'resources/read', params: { uri: 'docmd://context/skill' } });
      const localSkill = localRes?.result?.contents?.[0]?.text || '';
      assert(localSkill.includes('Local Override Skill'), 'project-local SKILL.md overrides docmd://context/skill');

      // getSkillsStatus parses dynamic .docmd-skills.json stamp cleanly
      const status = getSkillsStatus(dir);
      assert(typeof status.packageVersion === 'string' && status.packageVersion.length > 0, 'getSkillsStatus reports packageVersion');

      // Dynamic version stamping via installSkills + .docmd-skills.json
      const installRes = installSkills({ cwd: dir, targetDir: '.agents/skills' });
      const stampPath = path.join(dir, '.agents', 'skills', '.docmd-skills.json');
      assert(fs.existsSync(stampPath), 'installSkills writes .docmd-skills.json version stamp');
      const stamp = JSON.parse(fs.readFileSync(stampPath, 'utf8'));
      assert(stamp.version === installRes.version, '.docmd-skills.json records package version dynamically');

      // detectPackageManager & detectDocmdCore helpers
      assert(detectPackageManager(dir).name === 'npm', 'detectPackageManager defaults to npm');
      fs.writeFileSync(path.join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n', 'utf8');
      assert(detectPackageManager(dir).name === 'pnpm', 'detectPackageManager detects pnpm from pnpm-lock.yaml');
      assert(typeof detectDocmdCore(dir).installed === 'boolean', 'detectDocmdCore returns structured boolean');

      // runSkillsCommand completes cleanly in non-interactive mode without hanging
      const exitCode = await runSkillsCommand(['install', '.cursor/skills', '--no-core-check'], dir);
      assert(exitCode === 0, 'runSkillsCommand exits 0 in non-interactive mode');

      // Agent launcher flags (--claude, --codex, --gemini, --cursor, etc.)
      assert(AGENT_PROFILES.length === 8, 'exposes all 8 agent launcher profiles');
      assert(resolveAgentProfileFromArgs(['--codex'])?.id === 'codex', 'resolves --codex profile');
      assert(resolveAgentProfileFromArgs(['--claude'])?.id === 'claude', 'resolves --claude profile');
      assert(resolveAgentProfileFromArgs(['--gemini'])?.id === 'gemini', 'resolves --gemini profile');
      assert(resolveAgentProfileFromArgs(['--cursor'])?.id === 'cursor', 'resolves --cursor profile');

      const codexDir = setup('skills-agent-codex');
      const codexCode = await runSkillsCommand(['--codex', '--no-launch', '--no-core-check'], codexDir);
      assert(codexCode === 0, 'runSkillsCommand --codex --no-launch exits 0');
      assert(fs.existsSync(path.join(codexDir, '.agents', 'skills', 'docmd-skills', 'SKILL.md')), '--codex installs skills into .agents/skills');

      // Top-level CLI shorthand: `docmd --claude --no-launch`
      const claudeDir = setup('skills-core-shorthand');
      execFileSync(process.execPath, [DOCMD, '--claude', '--no-launch', '--no-core-check'], {
        cwd: claudeDir,
        stdio: 'pipe',
        encoding: 'utf8',
      });
      assert(fs.existsSync(path.join(claudeDir, '.claude', 'skills', 'docmd-skills', 'SKILL.md')), 'top-level docmd --claude installs skills into .claude/skills');

      // Bootstrap context + per-agent interactive launch args
      const ctxMissing = buildAgentBootstrapContext({
        cwd: claudeDir,
        targetDir: path.join(claudeDir, '.claude', 'skills'),
        installedSkills: ['docmd-skills', 'docmd-writer'],
        coreInstalled: false,
        packageManager: detectPackageManager(claudeDir),
      });
      assert(ctxMissing.includes('docmd-skills/SKILL.md'), 'bootstrap context points to installed SKILL.md');
      assert(ctxMissing.includes('npm install -D @docmd/core'), 'bootstrap context includes install command when core is missing');

      const claudeProfile = resolveAgentProfileFromArgs(['--claude']);
      const geminiProfile = resolveAgentProfileFromArgs(['--gemini']);
      const codexProfile = resolveAgentProfileFromArgs(['--codex']);
      const opencodeProfile = resolveAgentProfileFromArgs(['--opencode']);

      const claudeDefaultArgs = buildAgentLaunchArgs(claudeProfile, { systemContext: ctxMissing });
      assert(claudeDefaultArgs[0] === '--append-system-prompt' && claudeDefaultArgs.length === 3, 'Claude Code uses --append-system-prompt + kickoff prompt');
      assert(claudeDefaultArgs[2].includes('ask how you can help'), 'Claude default kickoff asks user how to proceed');

      const claudeCustomArgs = buildAgentLaunchArgs(claudeProfile, { systemContext: ctxMissing, userPrompt: 'Migrate MkDocs' });
      assert(claudeCustomArgs[0] === '--append-system-prompt' && claudeCustomArgs[2] === 'Migrate MkDocs', 'Claude custom prompt passes user prompt directly without asking');

      const claudeRawArgs = buildAgentLaunchArgs(claudeProfile, { systemContext: ctxMissing, raw: true });
      assert(claudeRawArgs.length === 0, '--raw launches blank session with zero injected args');

      const geminiCustomArgs = buildAgentLaunchArgs(geminiProfile, { systemContext: ctxMissing, userPrompt: 'Audit docs' });
      assert(geminiCustomArgs[0] === '-i' && geminiCustomArgs[1].includes('Proceed directly') && geminiCustomArgs[1].includes('Audit docs'), 'Gemini CLI uses -i interactive flag with direct prompt');

      const codexDefaultArgs = buildAgentLaunchArgs(codexProfile, { systemContext: ctxMissing });
      assert(codexDefaultArgs.length === 1 && codexDefaultArgs[0].includes('ask how you can help'), 'Codex default uses interactive positional prompt');

      const opencodeArgs = buildAgentLaunchArgs(opencodeProfile, { systemContext: ctxMissing, userPrompt: 'Init docs' });
      assert(opencodeArgs[0] === '--prompt' && opencodeArgs[1].includes('Init docs'), 'OpenCode uses --prompt flag');
    } finally {
      process.chdir(prevCwd);
    }
  },
});

export const results = {
  get passed() { return passed; },
  get failed() { return failed; },
  get failures() { return [...failures]; },
};
