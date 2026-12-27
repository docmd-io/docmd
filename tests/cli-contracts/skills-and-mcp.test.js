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
import { runTestFile, setup } from '../shared.js';
import {
  ALL_SKILLS,
  listBundledSkillResources,
  readBundledSkill,
  getSkillsStatus,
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

      // getSkillsStatus parses metadata.version cleanly
      const status = getSkillsStatus(dir);
      assert(typeof status.packageVersion === 'string' && status.packageVersion.length > 0, 'getSkillsStatus reports packageVersion');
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
