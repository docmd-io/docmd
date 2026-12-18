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

import { TUI } from '@docmd/api';
import { fsUtils as fs } from '@docmd/utils';
import path from 'path';
import readline from 'readline';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { version } = require('../../package.json');

const defaultConfigContent = `{
  "$schema": "./node_modules/@docmd/core/schema/docmd.schema.json",
  "title": "My Documentation",
  "url": "https://docs.myproject.com",
  "src": "docs",
  "out": "site",
  "template": "default",
  "cloud": {
    "projectId": "",
    "assistant": true
  },
  "theme": {
    "palette": "default",
    "font": "default",
    "appearance": "system",
    "codeHighlight": true
  },
  "layout": {
    "spa": true,
    "transitions": true,
    "header": {
      "enabled": true
    },
    "sidebar": {
      "collapsible": true,
      "defaultCollapsed": false
    },
    "optionsMenu": {
      "position": "header",
      "components": {
        "search": true,
        "themeSwitch": true
      }
    },
    "footer": {
      "style": "minimal",
      "content": "© ${new Date().getFullYear()} My Project.",
      "branding": true
    }
  },
  "minify": true,
  "autoTitleFromH1": true,
  "copyCode": true,
  "pageNavigation": true,
  "navigation": [
    { "title": "Quick Start", "path": "/", "icon": "zap" },
    { "title": "Agent Skills", "path": "/skills/", "icon": "brain-circuit", "tag": "NEW" },
    {
      "title": "Quick Guide",
      "icon": "book-open",
      "collapsible": false,
      "children": [
        { "title": "Install", "path": "https://docs.docmd.io/getting-started/installation/", "icon": "download", "external": true },
        { "title": "Configure", "path": "https://docs.docmd.io/configuration/overview/", "icon": "settings", "external": true },
        { "title": "Migrate", "path": "https://docs.docmd.io/migration/overview/", "icon": "arrow-left-right", "external": true },
        { "title": "Deploy", "path": "https://docs.docmd.io/deployment/", "icon": "rocket", "external": true }
      ]
    },
    { "title": "GitHub", "path": "https://github.com/docmd-io/docmd", "icon": "github", "external": true }
  ],
  "plugins": {
    "search": true,
    "git": {
      "commitHistory": true,
      "maxCommits": 5
    },
    "seo": {
      "defaultDescription": "Documentation built with docmd."
    }
  }
}
`;

const defaultGitignoreContent = `node_modules/
site/
.docmd/
.env
`;

const defaultIndexMdContent = `---
title: "Quick Start"
description: "Welcome to your new documentation site."
---

# Quick Start

This is the home page of your new **docmd** project. Edit \`docs/index.md\` and your site updates automatically.

## Run the dev server

\`\`\`bash
npx @docmd/core dev
\`\`\`

Open \`http://127.0.0.1:3000\`. The page reloads automatically as you edit.

## Build and check for production

\`\`\`bash
npx @docmd/core build
npx @docmd/core doctor
\`\`\`

Output goes to \`site/\`. Preview it locally with \`npx @docmd/core serve\`, or deploy that folder anywhere that serves static files.

## Project structure

\`\`\`text
.
├── docs/                  # Your Markdown content
│   ├── index.md           # You are here
│   └── skills.md          # AI coding agent skills guide
├── assets/                # Custom CSS, JS, and images
├── docmd.config.json      # Site configuration (with JSON Schema autocomplete)
└── package.json           # Dependencies and scripts
\`\`\`

## Features

### 1. Built-in containers

\`\`\`markdown
::: callout tip "Did you know?"
You can nest containers, add titles, and use Lucide icons.
:::

::: card "Flexible" icon:layout-grid
Organise content with cards, tiles, diffs, file trees, and colour swatches.

[View the docs →](https://docs.docmd.io){.docmd-button}
:::
\`\`\`

### 2. Synced tabs and code groups

\`\`\`\`markdown
::: tabs
== tab "JavaScript" icon:braces
\`\`\`javascript
console.log('Hello World');
\`\`\`

== tab "Python" icon:code
\`\`\`python
print('Hello World')
\`\`\`
:::
\`\`\`\`

### 3. Layouts and blog

Set \`layout:\` in any page's frontmatter to switch between \`doc\`, \`reference\`, \`article\`, \`landing\`, and \`blank\`. Add \`::: blogs\` on an index page to list articles with filtering, pagination, and an automatic RSS feed.

### 4. Built-in plugins

docmd ships with these core plugins ready to use, with no extra install required:

- **AI Assistant**: interactive documentation chat via local Ollama, a custom backend, or **Cloud Relay** (set \`cloud.assistant: false\` to disable, or add your \`cloud.projectId\` from [cloud.docmd.io](https://cloud.docmd.io))
- **Search**: offline BM25 and optional Int8 semantic vector search
- **OpenAPI**: interactive API reference pages and API Console
- **Sitemap** and **SEO**: Open Graph metadata, canonical URLs, and \`sitemap.xml\`
- **LLMs context**: \`llms.txt\`, \`llms-full.txt\`, and \`llms.json\` for AI agents
- **OKF**: Open Knowledge Format bundle at \`site/okf/\`
- **Mermaid**: diagram rendering with offline bundling
- **Git**: last-modified timestamps and commit history
- **Optional plugins**: install \`math\`, \`mdx\`, \`playground\`, \`pwa\`, or \`threads\` on demand with \`docmd add <name>\`

See the [full plugin list](https://docs.docmd.io/plugins/usage/).

## Next steps

- **[Install docmd](https://docs.docmd.io/getting-started/installation/)**
- **[Configure your site](https://docs.docmd.io/configuration/overview/)**
- **[Browse templates and palettes](https://docs.docmd.io/theming/templates/)**
- **[Deploy to production](https://docs.docmd.io/deployment/)**
- **[GitHub repository](https://github.com/docmd-io/docmd/)**`;

const defaultSkillsMdContent = `---
title: "Agent Skills"
description: "Teach AI coding agents to work with docmd projects"
---

# Agent Skills

docmd ships a **modular skill set** (\`@docmd/skills\`) built right into the CLI for AI coding agents (Claude Code, Codex, Antigravity, Cursor, Gemini CLI, GitHub Copilot, and Windsurf). The skills teach your agent the \`docmd\` CLI, typed configuration, layouts, blog system, containers, plugins, and the \`docmd mcp\` server.

## Install in One Command

\`\`\`bash
# Auto-detects your AI agent/IDE directories and installs docmd + docmd-writer skills
npx docmd skills install

# Install globally across all projects (~/.agents, ~/.claude, ~/.cursor, etc.)
npx docmd skills install --global

# Include the framework/plugin developer skill (docmd-dev)
npx docmd skills install --dev
\`\`\`

## What gets installed

| Skill | Audience | Included by default |
| :--- | :--- | :--- |
| **\`docmd-skills\`** | Site operator (CLI, typed config, layouts, blogs, containers, plugins, MCP, deploy) | Yes |
| **\`docmd-writer\`** | Technical writer (Diataxis structure, voice, code blocks, release notes) | Yes |
| **\`docmd-dev\`** | Framework / plugin / template contributor | With \`--dev\` (or auto-detected in plugin repos) |

## Check status, update, or remove

\`\`\`bash
npx docmd skills status
npx docmd skills install   # idempotent update to match your installed docmd version
npx docmd skills remove
\`\`\`
`;

const defaultPackageJson = {
  name: "my-docs",
  version: "0.0.1",
  private: true,
  type: "module",
  scripts: {
    "dev": "docmd dev",
    "build": "docmd build",
    "serve": "docmd serve",
    "doctor": "docmd doctor"
  },
  dependencies: {
    "@docmd/core": `^${version}`
  }
};

export async function initProject(opts: { force?: boolean; yes?: boolean } = {}) {
  const baseDir = process.cwd();
  const packageJsonFile = path.join(baseDir, 'package.json');
  const configFile = path.join(baseDir, 'docmd.config.json');
  const docsDir = path.join(baseDir, 'docs');
  const indexMdFile = path.join(docsDir, 'index.md');
  const skillsMdFile = path.join(docsDir, 'skills.md');
  const skillFile = path.join(baseDir, 'SKILL.md');
  const gitignoreFile = path.join(baseDir, '.gitignore');
  const assetsDir = path.join(baseDir, 'assets');
  const assetsCssDir = path.join(assetsDir, 'css');
  const assetsJsDir = path.join(assetsDir, 'js');
  const assetsImagesDir = path.join(assetsDir, 'images');

  const existingFiles = [];
  const dirExists = {
    docs: false,
    assets: false
  };

  TUI.section('Project Setup');

  // Check if package.json exists
  if (!await fs.pathExists(packageJsonFile)) {
    await fs.writeJson(packageJsonFile, defaultPackageJson, { spaces: 2 });
    TUI.step('Created package.json', 'DONE');
  } else {
    TUI.step('Using existing package.json', 'SKIP');
  }

  // Create .gitignore if missing (never overwrite an existing project .gitignore)
  if (!await fs.pathExists(gitignoreFile)) {
    await fs.writeFile(gitignoreFile, defaultGitignoreContent, 'utf8');
    TUI.step('Created .gitignore', 'DONE');
  }

  // Check each configuration file variant individually
  if (await fs.pathExists(configFile)) {
    existingFiles.push('docmd.config.json');
  }
  const jsConfigFile = path.join(baseDir, 'docmd.config.js');
  if (await fs.pathExists(jsConfigFile)) {
    existingFiles.push('docmd.config.js');
  }
  const tsConfigFile = path.join(baseDir, 'docmd.config.ts');
  if (await fs.pathExists(tsConfigFile)) {
    existingFiles.push('docmd.config.ts');
  }

  // Check for the legacy config.js
  const oldConfigFile = path.join(baseDir, 'config.js');
  if (await fs.pathExists(oldConfigFile)) {
    existingFiles.push('config.js');
  }

  // Check if docs directory exists
  if (await fs.pathExists(docsDir)) {
    dirExists.docs = true;
    if (await fs.pathExists(indexMdFile)) {
      existingFiles.push('docs/index.md');
    }
    if (await fs.pathExists(skillsMdFile)) {
      existingFiles.push('docs/skills.md');
    }
  }

  // Check if assets directory exists
  if (await fs.pathExists(assetsDir)) {
    dirExists.assets = true;
  }

  // Determine if we should override existing files
  let shouldOverride = !!opts.force;
  if (existingFiles.length > 0 && !shouldOverride) {
    TUI.warn('Existing files detected:');
    existingFiles.forEach(file => TUI.item('', file));

    // In a non-interactive environment (CI, piped input, Docker without -it,
    // npx with no TTY), skip the prompt. Default to "no" for safety unless
    // --yes is passed.
    const isInteractive = !!process.stdin.isTTY;
    if (!isInteractive) {
      if (opts.yes) {
        shouldOverride = true;
        TUI.dim('  (non-interactive mode + --yes: overriding existing files)');
      } else {
        shouldOverride = false;
        TUI.dim('  (non-interactive mode: keeping existing files. Pass --force to override.)');
      }
    } else {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      const answer = await new Promise(resolve => {
        rl.question(`\n ${TUI.bold('Do you want to override these files?')} (y/N): `, resolve);
      });

      rl.close();

      shouldOverride = (answer as string).toLowerCase() === 'y';
    }

    if (!shouldOverride) {
      TUI.step('Maintaining existing files', 'SKIP');
    }
  } else if (existingFiles.length > 0 && shouldOverride) {
    TUI.warn(`Overriding ${existingFiles.length} existing file(s) (--force)`);
  }

  // Create docs directory if it doesn't exist
  if (!dirExists.docs) {
    await fs.ensureDir(docsDir);
    TUI.step('Created docs/ directory', 'DONE');
  } else {
    TUI.step('Using existing docs/ directory', 'SKIP');
  }

  // Create assets directory structure if it doesn't exist
  if (!dirExists.assets) {
    await fs.ensureDir(assetsDir);
    await fs.ensureDir(assetsCssDir);
    await fs.ensureDir(assetsJsDir);
    await fs.ensureDir(assetsImagesDir);
    TUI.step('Created assets/ infrastructure', 'DONE');
  } else {
    TUI.step('Using existing assets/ directory', 'SKIP');
    if (!await fs.pathExists(assetsCssDir)) await fs.ensureDir(assetsCssDir);
    if (!await fs.pathExists(assetsJsDir)) await fs.ensureDir(assetsJsDir);
    if (!await fs.pathExists(assetsImagesDir)) await fs.ensureDir(assetsImagesDir);
  }

  // Write config file if it doesn't exist or user confirmed override
  if (!await fs.pathExists(configFile) && !await fs.pathExists(jsConfigFile) && !await fs.pathExists(tsConfigFile) || shouldOverride) {
    await fs.writeFile(configFile, defaultConfigContent, 'utf8');
    TUI.step(`${shouldOverride ? 'Updated' : 'Created'} docmd.config.json`, 'DONE');
  } else {
    TUI.step('Using existing configuration', 'SKIP');
  }

  // Write index.md file if it doesn't exist or user confirmed override
  if (!await fs.pathExists(indexMdFile)) {
    await fs.writeFile(indexMdFile, defaultIndexMdContent, 'utf8');
    TUI.step('Created docs/index.md', 'DONE');
  } else if (shouldOverride) {
    await fs.writeFile(indexMdFile, defaultIndexMdContent, 'utf8');
    TUI.step('Updated docs/index.md', 'DONE');
  } else {
    TUI.step('Using existing docs/index.md', 'SKIP');
  }

  // Write skills.md (the Agent Skills docs page) if it doesn't exist or user confirmed override
  if (!await fs.pathExists(skillsMdFile)) {
    await fs.writeFile(skillsMdFile, defaultSkillsMdContent, 'utf8');
    TUI.step('Created docs/skills.md', 'DONE');
  } else if (shouldOverride) {
    await fs.writeFile(skillsMdFile, defaultSkillsMdContent, 'utf8');
    TUI.step('Updated docs/skills.md', 'DONE');
  } else {
    TUI.step('Using existing docs/skills.md', 'SKIP');
  }

  // Notify humans and AI agents about built-in agent skills
  if (!await fs.pathExists(skillFile) || shouldOverride) {
    TUI.info(`AI Agent Tip: Run ${TUI.cyan('npx docmd skills install')} to teach your AI coding agent docmd syntax & best practices.`);
  } else {
    TUI.step('Using existing SKILL.md', 'SKIP');
  }

  TUI.footer();
  TUI.success('Initialisation complete. Run `npm install` to setup dependencies.');
}