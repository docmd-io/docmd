<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <b>中文</b> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>面向人类与 AI 智能体的文档引擎。</b><br/>
    开源 Markdown 文档编译器：一份源码同时生成静态文档站、离线向量搜索、<br/>
    <code>llms.txt</code>、OKF 知识图谱与本地 IDE MCP 服务。
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="月下载量"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub Stars"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="MIT 许可证"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">官网</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">文档</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">在线编辑器</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">博客</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">讨论区</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="docmd 文档预览" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## 快速开始

在任意 Markdown 文件目录中运行 `docmd`（需要 **Node.js 20+**）：

```bash
npx @docmd/core dev
```

打开 `http://127.0.0.1:3000`。路由、导航、搜索与元数据全部直接根据目录结构自动推断。

生产构建：

```bash
npx @docmd/core build
```

生成的静态站点可部署至 Cloudflare Pages、Vercel、Netlify、GitHub Pages、S3、NGINX、Caddy、Docker 或隔离的 `file://` 离线环境（`docmd build --offline`）。

### 让你的 AI 智能体帮你配置

一条命令加载官方 `docmd` 技能并启动你的编程智能体，甚至无需先安装 `@docmd/core`：

```bash
npx docmd-skills --claude
```

预定义智能体参数（同时支持 `npx docmd-skills` 与 `npx @docmd/core`）：

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

可传入初始任务（`npx docmd-skills --codex "Set up docs"`），或使用 `--raw` 启动空白会话。使用其他智能体？运行 `npx docmd-skills`（自动检测 `.agents/skills`）或 `npx docmd-skills <target-dir>`。

<details>
  <summary><b>全局安装与 Docker</b></summary>

<br/>

全局安装：

```bash
npm install -g @docmd/core
# 或: pnpm add -g @docmd/core
```

通过 Docker 运行（默认入口为自带 `/healthz` 的 `docmd serve`）：

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## 一份源码，全表面编译

编辑同一份 Markdown 目录，一次构建即可编译出面向人类与机器的所有知识表面：

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[阅读与其他文档工具的完整对比 →](https://docs.docmd.io/comparison/)**

## 核心能力

* **0 KB 客户端框架 JS：** 编译为支持 SPA 路由的纯静态 HTML，借助 `.docmd/` 缓存实现 50 ms 以内增量重建，并支持可插拔的 JavaScript（`@docmd/engine-js`）、原生 Rust（`@docmd/engine-rust`）与 Python（`@docmd/engine-python`）解析引擎。
* **极简 Default UI 与可扩展模板体系：** 内置简洁的 Default UI 以及 Classic、Summer 模板，支持配色方案切换与五种页面布局（`doc`、`reference`、`article`、`landing`、`blank`）。模板遵循标准 npm 包契约，开发者可自行编写并发布自定义模板。
* **20 种内置 Markdown 容器：** 提示框（兼容 VitePress 与 Docusaurus 别名）、代码组、差异对比、文件树、API 参数、色卡、预览瓷砖、选项卡、步骤条、Mermaid 图表、带 RSS/Atom 订阅的博客列表，以及交互式 OpenAPI 3.x API 控制台。
* **本地隐私搜索与原生 AI 协议栈：** 浏览器端 BM25 + Int8 混合向量搜索（仅 `3.2 KB` 客户端）、`llms.txt` 与 `llms-full.txt` 文本流、Open Knowledge Format (OKF) YAML 知识图谱、本地 stdio 与 HTTP MCP 服务（`search_docs`、`read_doc`、`list_docs`、`validate_docs`、`get_llms_context`）以及 `docmd skills`。
* **面向规模化与离线交付：** 支持分组切换的多项目工作区、带标签的多版本文档、支持 RTL 与缺省回退的多语言 i18n、自包含 `file://` 构建（`--offline`），以及基于 `lite-audit` 的 `docmd doctor` 深度诊断。

**[了解模板与自定义模板开发 →](https://docs.docmd.io/development/building-templates/)**

## CLI

| 命令 | 说明 |
| :--- | :--- |
| `docmd dev` | 启动带实时重载的本地开发服务器 |
| `docmd build` | 编译静态站点、搜索索引与各类 AI 知识表面 |
| `docmd serve` | 一次构建并提供生产服务，包含 `/healthz`、可选 HTTP MCP 与 Actions |
| `docmd doctor` | 审计配置、失效链接、资源、泄露密钥与安全隐患（`--fix`） |
| `docmd skills` | 安装或管理官方 AI 编程智能体技能 |
| `docmd live` | 启动浏览器端在线实时编辑器 |
| `docmd mcp` | 通过本地 stdio 运行 Model Context Protocol 服务 |
| `docmd migrate` | 从 20 个受支持的文档平台迁移（`--auto`、`--dry-run`） |
| `docmd deploy` | 生成 Cloudflare、Vercel、Netlify、GitHub Pages、Docker、NGINX 或 Caddy 部署预设 |
| `docmd add / remove` | 安装或卸载插件与模板 |
| `docmd init / validate / stop` | 初始化配置、校验链接或停止后台服务 |

**[查看全部 CLI 命令 →](https://docs.docmd.io/reference/cli-commands/)**

## 插件

核心插件内置即用；可选插件可通过 `docmd add <name>` 按需安装。

| 插件 | 层级 | 用途 |
| :--- | :---: | :--- |
| `search` | 核心 | 离线 BM25 与 Int8 语义向量混合搜索 |
| `ai` | 核心 | 基于本地 Ollama、自建后端或 Cloud Relay 的 RAG 文档助手 |
| `openapi` | 核心 | OpenAPI 3.x 接口参考页与交互式 API 控制台 |
| `mermaid` | 核心 | 零额外开销按需加载的 Mermaid 图表渲染 |
| `llms` / `okf` | 核心 | `llms.txt`、`llms-full.txt` 与 Open Knowledge Format 知识包 |
| `seo` / `sitemap` / `analytics` | 核心 | Open Graph、规范链接、`sitemap.xml` 与 8 种统计分析服务 |
| `git` | 核心 | 提交历史、贡献者与最后更新时间元数据 |
| `playground` | 可选 | 浏览器内交互式代码沙盒 |
| `mdx` | 可选 | 在 Markdown 中静态编译 JSX 容器语法 |
| `math` | 可选 | KaTeX 与 LaTeX 数学公式排版 |
| `pwa` | 可选 | Progressive Web App 清单与离线 Service Worker |
| `threads` | 可选 | 文档内嵌讨论线程 *(由 @svallory 贡献)* |

**[开发自定义插件 →](https://docs.docmd.io/development/building-plugins/)**

## AI 助手与 Cloud Relay

内置 RAG 助手直接基于文档内容回答并引用准确段落。你可以接入本地 Ollama 实例或自建后端，也可以通过 **Cloud Relay** 在静态托管环境下实现加密 BYOK 转发，无需向浏览器暴露 API 密钥：

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay 使用你自己的服务商密钥即可免费运行；模型调用费用由所选 AI 服务商直接计费。

**[配置 Cloud Relay →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[阅读 AI 助手文档 →](https://docs.docmd.io/plugins/ai/)**

## 迁移

从 **20 个受支持的文档平台**一键迁移现有文档站点，完整保留 Markdown 文件、静态资源与 URL 结构：

```bash
# 自动检测当前目录中的文档平台
npx @docmd/core migrate --auto

# 或显式指定平台参数（添加 --dry-run 可先预览变更）
npx @docmd/core migrate --<platform>
```

支持的平台参数：`--docusaurus`、`--mintlify`、`--mkdocs`、`--vitepress`、`--starlight`、`--gitbook`、`--nextra`、`--fumadocs`、`--vocs`、`--rspress`、`--docsify`、`--mdbook`、`--hugo`、`--readme`、`--fern`、`--redocly`、`--vuepress`、`--docus`、`--jekyll`、`--github-wiki`。

**[阅读迁移指南 →](https://docs.docmd.io/migration/overview/)**

## 配置与 API

配置完全可选。当需要自定义导航、模板、工作区、版本或多语言时，添加 `docmd.config.json`（或 `.ts` / `.js`）：

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

在 Node.js 脚本或 CI 流水线中调用编程 API（支持 ESM 与 CommonJS）：

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[配置参考 →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Node API 参考 →](https://docs.docmd.io/development/node-api-reference/)**

## 赞助商

`docmd` 采用 MIT 协议并独立维护。编译器、官方插件以及独立微库（`lite-template`、`lite-matter`、`lite-hl`、`lite-mdx`、`lite-audit`、`embed-lite`、`aiplug`）均开源且无付费墙限制。

如果你的团队依赖 `docmd`，欢迎在 [GitHub Sponsors](https://github.com/sponsors/docmd-io) 上赞助开发。赞助商将展示在此处及 [docmd.io](https://docmd.io)。

## 社区

* **官方文档：** [docs.docmd.io](https://docs.docmd.io)
* **讨论区：** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **问题反馈：** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **参与贡献：** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **安全策略：** [SECURITY.md](.github/SECURITY.md)

## 许可证

MIT 许可证。详见 [LICENSE](LICENSE)。
