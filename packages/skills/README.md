# @docmd/skills

Official modular AI agent skills for [docmd](https://docmd.io), shipped in lockstep with `@docmd/core` so your coding agents always know the latest docmd CLI, configuration schema, layouts, blog system, containers, and plugin/template APIs.

## Quick Start

```bash
# Auto-detects Claude Code, Codex, Antigravity, Cursor, Gemini CLI, Copilot, and Windsurf
npx docmd skills install

# Install globally for all projects
npx docmd skills install --global

# Include the framework & plugin developer skill (docmd-dev)
npx docmd skills install --dev
```

## Included Skills

| Skill | Audience | Default |
| :--- | :--- | :--- |
| `docmd-skills` | Site operators & users (CLI, config, layouts, blog, containers, plugins, MCP, deploy) | Included |
| `docmd-writer` | Technical writers (Diataxis structure, voice, code blocks, OKF metadata) | Included |
| `docmd-dev` | Framework, plugin, template, and engine developers | Auto-enabled in plugin/monorepo repos or `--dev` |
