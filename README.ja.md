<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <b>日本語</b> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>人間と AI エージェントのためのドキュメント基盤。</b><br/>
    1 つのソースから静的ドキュメント、オフラインベクトル検索、<code>llms.txt</code>、<br/>
    OKF グラフ、ローカル IDE MCP サーバーを生成するオープンソース Markdown コンパイラ。
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="月間ダウンロード数"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub スター"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="MIT ライセンス"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">公式サイト</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">ドキュメント</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">ライブエディタ</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">ブログ</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">ディスカッション</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="docmd ドキュメントプレビュー" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## クイックスタート

Markdown ファイルのあるディレクトリで `docmd` を実行します（**Node.js 20+** が必要）：

```bash
npx @docmd/core dev
```

`http://127.0.0.1:3000` を開きます。ルーティング、ナビゲーション、検索、メタデータはディレクトリ構造から自動的に推測されます。

本番ビルド：

```bash
npx @docmd/core build
```

静的出力は Cloudflare Pages、Vercel、Netlify、GitHub Pages、S3、NGINX、Caddy、Docker、またはエアギャップ環境の `file://` 配信（`docmd build --offline`）へデプロイできます。

### AI エージェントにセットアップを任せる

`@docmd/core` をインストールする前でも、1 つのコマンドで公式 `docmd` スキルを読み込み、コーディングエージェントを起動できます：

```bash
npx docmd-skills --claude
```

定義済みエージェントフラグ（`npx docmd-skills` と `npx @docmd/core` の両方で利用可能）：

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

開始タスクを指定する（`npx docmd-skills --codex "Set up docs"`）か、`--raw` で空のセッションを開けます。別のエージェントを使う場合は `npx docmd-skills`（`.agents/skills` を自動検出）または `npx docmd-skills <target-dir>` を実行してください。

<details>
  <summary><b>グローバルインストールと Docker</b></summary>

<br/>

グローバルインストール：

```bash
npm install -g @docmd/core
# または: pnpm add -g @docmd/core
```

Docker で実行（デフォルトのエントリポイントは `/healthz` 付きの `docmd serve`）：

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## 1 つのソース。すべてのサーフェス。

1 つの Markdown ツリーを編集するだけで、人間向け・機械向けのすべてのナレッジサーフェスを 1 回のビルドでコンパイルします：

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[他のドキュメントツールとの詳細比較を読む →](https://docs.docmd.io/comparison/)**

## 主な機能

* **クライアントフレームワーク JS 0 KB：** SPA 遷移対応の静的 HTML を出力し、`.docmd/` キャッシュによる 50 ms 未満のインクリメンタル再ビルドと、JavaScript（`@docmd/engine-js`）・ネイティブ Rust（`@docmd/engine-rust`）・Python（`@docmd/engine-python`）の差し替え可能な Markdown エンジンを備えます。
* **ミニマルな Default UI と拡張可能なテンプレート：** クリーンな Default UI に加えて Classic と Summer、切り替え可能なカラーパレット、5 種類のレイアウト（`doc`、`reference`、`article`、`landing`、`blank`）を搭載。テンプレートは標準 npm パッケージ仕様に従うため、独自テンプレートを作成・公開できます。
* **20 種類の内蔵 Markdown コンテナ：** コールアウト（VitePress / Docusaurus エイリアス対応）、コードグループ、Diff、ファイルツリー、API パラメータ、カラーブロック、プレビュータイル、タブ、ステップ、Mermaid 図表、RSS/Atom フィード付きブログ一覧、対話型 OpenAPI 3.x API コンソール。
* **プライベートなオフライン検索とネイティブ AI スタック：** ブラウザ内ハイブリッド BM25 + Int8 ベクトル検索（`3.2 KB` クライアント）、`llms.txt` / `llms-full.txt` ストリーム、Open Knowledge Format (OKF) YAML グラフ、ローカル stdio / HTTP MCP サーバー（`search_docs`、`read_doc`、`list_docs`、`validate_docs`、`get_llms_context`）、および `docmd skills`。
* **大規模運用とオフライン配信に対応：** グループ化スイッチャー付きマルチプロジェクトワークスペース、タグ付きバージョン管理、RTL およびフォールバック対応の多言語 i18n、自己完結型 `file://` ビルド（`--offline`）、`lite-audit` 採用の `docmd doctor` 監査。

**[テンプレートと作成ガイドを見る →](https://docs.docmd.io/development/building-templates/)**

## CLI

| コマンド | 説明 |
| :--- | :--- |
| `docmd dev` | ライブリロード付きのローカル開発サーバーを起動 |
| `docmd build` | 静的サイト、検索インデックス、各種 AI サーフェスをビルド |
| `docmd serve` | 1 回ビルドして `/healthz`、オプションの HTTP MCP、Actions 付きで本番配信 |
| `docmd doctor` | 設定、リンク切れ、アセット、シークレット漏洩、セキュリティ問題を監査（`--fix`） |
| `docmd skills` | 公式 AI コーディングエージェントスキルをインストール・管理 |
| `docmd live` | ブラウザベースのライブエディタを起動 |
| `docmd mcp` | ローカル stdio 経由で Model Context Protocol サーバーを実行 |
| `docmd migrate` | 20 種類のドキュメントプラットフォームから移行（`--auto`、`--dry-run`） |
| `docmd deploy` | Cloudflare、Vercel、Netlify、GitHub Pages、Docker、NGINX、Caddy 用プリセットを生成 |
| `docmd add / remove` | プラグインやテンプレートをインストール・削除 |
| `docmd init / validate / stop` | 設定生成、リンク検証、バックグラウンドサーバー停止 |

**[すべての CLI コマンドを見る →](https://docs.docmd.io/reference/cli-commands/)**

## プラグイン

コアプラグインは標準搭載されており、オプションプラグインは `docmd add <name>` でオンデマンド追加できます。

| プラグイン | 種別 | 用途 |
| :--- | :---: | :--- |
| `search` | Core | オフライン BM25 + Int8 セマンティックベクトル検索 |
| `ai` | Core | ローカル Ollama、独自バックエンド、または Cloud Relay 経由の RAG アシスタント |
| `openapi` | Core | OpenAPI 3.x リファレンスページと対話型 API コンソール |
| `mermaid` | Core | ゼロオーバーヘッド遅延読み込みによる Mermaid 図表レンダリング |
| `llms` / `okf` | Core | `llms.txt`、`llms-full.txt`、Open Knowledge Format バンドル生成 |
| `seo` / `sitemap` / `analytics` | Core | Open Graph、正規 URL、`sitemap.xml`、8 種類の解析プロバイダ |
| `git` | Core | コミット履歴、コントリビュータ、最終更新日時メタデータ |
| `playground` | Optional | ブラウザ内対話型コードサンドボックス |
| `mdx` | Optional | Markdown 内で静的コンパイルされる JSX コンテナ構文 |
| `math` | Optional | KaTeX と LaTeX による数式レンダリング |
| `pwa` | Optional | Progressive Web App マニフェストとオフライン Service Worker |
| `threads` | Optional | ドキュメント内インラインディスカッション *(作成: @svallory)* |

**[自作プラグインを開発する →](https://docs.docmd.io/development/building-plugins/)**

## AI アシスタント & Cloud Relay

内蔵 RAG アシスタントはドキュメントを直接参照し、該当箇所を引用して回答します。ローカルの Ollama や自社バックエンドに接続できるほか、**Cloud Relay** を使えば、ブラウザに API キーを露出せず静的ホスティング上で暗号化 BYOK ストリーミングを利用できます：

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay はご自身のプロバイダキーで無料で利用できます。モデル利用料は選択した AI プロバイダから直接請求されます。

**[Cloud Relay を設定する →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[AI アシスタントのドキュメントを読む →](https://docs.docmd.io/plugins/ai/)**

## 移行

Markdown ファイル、静的アセット、URL 構造を保ったまま、**20 種類の対応プラットフォーム**から既存サイトを移行できます：

```bash
# カレントディレクトリのプラットフォームを自動検出
npx @docmd/core migrate --auto

# またはプラットフォームフラグを明示指定（--dry-run で事前確認）
npx @docmd/core migrate --<platform>
```

対応フラグ：`--docusaurus`、`--mintlify`、`--mkdocs`、`--vitepress`、`--starlight`、`--gitbook`、`--nextra`、`--fumadocs`、`--vocs`、`--rspress`、`--docsify`、`--mdbook`、`--hugo`、`--readme`、`--fern`、`--redocly`、`--vuepress`、`--docus`、`--jekyll`、`--github-wiki`。

**[移行ガイドを読む →](https://docs.docmd.io/migration/overview/)**

## 設定 & API

設定ファイルは任意です。ナビゲーション、テンプレート、ワークスペース、バージョン、多言語をカスタマイズする場合に `docmd.config.json`（または `.ts` / `.js`）を追加します：

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Node.js スクリプトや CI パイプラインからプログラマティック API を利用できます（ESM / CommonJS 対応）：

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[設定リファレンス →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Node API リファレンス →](https://docs.docmd.io/development/node-api-reference/)**

## スポンサー

`docmd` は MIT ライセンスで独立してメンテナンスされています。コンパイラ、公式プラグイン、独立マイクロライブラリ（`lite-template`、`lite-matter`、`lite-hl`、`lite-mdx`、`lite-audit`、`embed-lite`、`aiplug`）はすべてオープンソースで、コンパイラ機能の有料制限はありません。

チームで `docmd` を活用している場合は、[GitHub Sponsors](https://github.com/sponsors/docmd-io) での支援をご検討ください。スポンサーはここおよび [docmd.io](https://docmd.io) に掲載されます。

## コミュニティ

* **ドキュメント：** [docs.docmd.io](https://docs.docmd.io)
* **ディスカッション：** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **課題報告：** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **コントリビューション：** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **セキュリティ：** [SECURITY.md](.github/SECURITY.md)

## ライセンス

MIT ライセンス。詳細は [LICENSE](LICENSE) をご覧ください。
