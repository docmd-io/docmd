<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <b>DE</b> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>Dokumentation für Menschen und KI-Agenten.</b><br/>
    Open-Source-Markdown-Compiler für statische Dokumentation, Offline-Vektorsuche,<br/>
    <code>llms.txt</code>, OKF-Graphen und einen lokalen IDE-MCP-Server aus einer Quelle.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="monatliche Downloads"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="GitHub-Sterne"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="MIT-Lizenz"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Website</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Dokumentation</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Live-Editor</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Blog</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Diskussionen</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="docmd Dokumentationsvorschau" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Schnellstart

Führe `docmd` in einem beliebigen Ordner mit Markdown-Dateien aus (erfordert **Node.js 20+**):

```bash
npx @docmd/core dev
```

Öffne `http://127.0.0.1:3000`. Routen, Navigation, Suche und Metadaten werden direkt aus deiner Ordnerstruktur abgeleitet.

Für die Produktion bauen:

```bash
npx @docmd/core build
```

Die statische Ausgabe lässt sich auf Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker oder in isolierten `file://`-Umgebungen (`docmd build --offline`) bereitstellen.

### Lass deinen KI-Agenten alles einrichten

Lade offizielle `docmd`-Skills und starte deinen Coding-Agenten mit einem Befehl, noch bevor du `@docmd/core` installierst:

```bash
npx docmd-skills --claude
```

Vordefinierte Agent-Flags (funktionieren mit `npx docmd-skills` und `npx @docmd/core`):

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Übergib eine Startaufgabe (`npx docmd-skills --codex "Set up docs"`) oder `--raw` für eine leere Sitzung. Du nutzt einen anderen Agenten? Führe `npx docmd-skills` (erkennt `.agents/skills` automatisch) oder `npx docmd-skills <target-dir>` aus.

<details>
  <summary><b>Globale Installation und Docker</b></summary>

<br/>

Global installieren:

```bash
npm install -g @docmd/core
# oder: pnpm add -g @docmd/core
```

Mit Docker starten (`docmd serve` ist der Standard-Entrypoint mit `/healthz`):

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## Eine Quelle. Jede Oberfläche.

Bearbeite einen einzelnen Markdown-Baum, um alle menschlichen und maschinenlesbaren Wissensoberflächen in einem Build-Lauf zu kompilieren:

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Vollständigen Vergleich mit anderen Dokumentationstools lesen →](https://docs.docmd.io/comparison/)**

## Fähigkeiten

* **0 KB Client-Framework-JS:** Kompiliert in statisches HTML mit SPA-Navigation, inkrementellen Rebuilds unter 50 ms über `.docmd/`-Caching sowie austauschbaren Markdown-Engines in JavaScript (`@docmd/engine-js`), nativem Rust (`@docmd/engine-rust`) oder Python (`@docmd/engine-python`).
* **Minimales Default UI & erweiterbare Templates:** Enthält das reduzierte Default UI sowie Classic und Summer, wechselbare Farbpaletten und fünf Seitenlayouts (`doc`, `reference`, `article`, `landing`, `blank`). Templates folgen einem standardisierten npm-Paketvertrag, sodass sich eigene Templates erstellen und veröffentlichen lassen.
* **20 integrierte Markdown-Container:** Callouts (inklusive VitePress- und Docusaurus-Aliase), Code-Gruppen, Diffs, Dateibäume, API-Parameter, Farbblöcke, Vorschaukacheln, Tabs, Schritte, Mermaid-Diagramme, Blog-Übersichten mit RSS/Atom-Feeds und eine interaktive OpenAPI-3.x-API-Konsole.
* **Private Offline-Suche & nativer KI-Stack:** Hybride BM25- und Int8-Vektorsuche direkt im Browser (`3,2 KB` Client), `llms.txt`- und `llms-full.txt`-Streams, Open Knowledge Format (OKF) YAML-Graphen, lokaler stdio- und HTTP-MCP-Server (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`) sowie `docmd skills`.
* **Für große Projekte & Offline-Betrieb gebaut:** Multi-Projekt-Workspaces mit gruppierten Wechslern, Versionierung mit Tags, sprachbewusstes i18n mit RTL und Fallbacks für fehlende Seiten, eigenständige `file://`-Builds (`--offline`) und tiefgehende Prüfungen per `docmd doctor` auf Basis von `lite-audit`.

**[Templates und Template-Entwicklung erkunden →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Befehl | Beschreibung |
| :--- | :--- |
| `docmd dev` | Lokalen Entwicklungsserver mit Live-Reload starten |
| `docmd build` | Statische Website, Suchindex und KI-Oberflächen kompilieren |
| `docmd serve` | Einmal bauen und produktiv ausliefern mit `/healthz`, optionalem HTTP-MCP und Actions |
| `docmd doctor` | Konfiguration, defekte Links, Assets, geleakte Secrets und Sicherheitsprobleme prüfen (`--fix`) |
| `docmd skills` | Offizielle KI-Coding-Agent-Skills installieren oder verwalten |
| `docmd live` | Browserbasierten Live-Editor starten |
| `docmd mcp` | Model Context Protocol Server über lokales stdio ausführen |
| `docmd migrate` | Von 20 unterstützten Dokumentationsplattformen migrieren (`--auto`, `--dry-run`) |
| `docmd deploy` | Presets für Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX oder Caddy erzeugen |
| `docmd add / remove` | Plugins und Templates installieren oder entfernen |
| `docmd init / validate / stop` | Konfiguration anlegen, Links prüfen oder laufende Server stoppen |

**[Alle CLI-Befehle ansehen →](https://docs.docmd.io/reference/cli-commands/)**

## Plugins

Core-Plugins sind integriert; optionale Plugins werden bei Bedarf mit `docmd add <name>` installiert.

| Plugin | Stufe | Zweck |
| :--- | :---: | :--- |
| `search` | Core | Offline-BM25- und semantische Int8-Vektorsuche |
| `ai` | Core | RAG-Assistent über lokales Ollama, eigenes Backend oder Cloud Relay |
| `openapi` | Core | OpenAPI-3.x-Referenzseiten und interaktive API-Konsole |
| `mermaid` | Core | Diagramm-Rendering mit Lazy-Loading ohne Mehraufwand |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt` und Open Knowledge Format Bundles |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, kanonische URLs, `sitemap.xml` und 8 Analytics-Anbieter |
| `git` | Core | Commit-Verlauf, Mitwirkende und Zeitstempel der letzten Änderung |
| `playground` | Optional | Interaktive Code-Sandboxes im Browser |
| `mdx` | Optional | Statisch kompilierte JSX-Container-Syntax in Markdown |
| `math` | Optional | Mathematischer Formelsatz mit KaTeX und LaTeX |
| `pwa` | Optional | Progressive-Web-App-Manifest und Offline-Service-Worker |
| `threads` | Optional | Inline-Diskussionen in der Dokumentation *(von @svallory)* |

**[Eigenes Plugin entwickeln →](https://docs.docmd.io/development/building-plugins/)**

## KI-Assistent & Cloud Relay

Der integrierte RAG-Assistent beantwortet Fragen direkt auf Grundlage deiner Dokumentation und zitiert exakte Textstellen. Verbinde ihn mit einer lokalen Ollama-Instanz oder deinem eigenen Backend, oder nutze **Cloud Relay** für verschlüsseltes BYOK-Streaming bei statischem Hosting, ohne API-Schlüssel im Browser preiszugeben:

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay ist mit deinem eigenen Anbieter-Schlüssel kostenlos nutzbar; die Modellnutzung wird direkt über deinen gewählten KI-Anbieter abgerechnet.

**[Cloud Relay einrichten →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[KI-Assistent-Dokumentation lesen →](https://docs.docmd.io/plugins/ai/)**

## Migration

Übertrage bestehende Dokumentation von einer von **20 unterstützten Plattformen** und behalte dabei deine Markdown-Dateien, statischen Assets und URLs bei:

```bash
# Plattform im aktuellen Verzeichnis automatisch erkennen
npx @docmd/core migrate --auto

# Oder Plattform-Flag explizit angeben (--dry-run für Vorschau)
npx @docmd/core migrate --<platform>
```

Unterstützte Flags: `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Migrationsanleitung lesen →](https://docs.docmd.io/migration/overview/)**

## Konfiguration & API

Konfiguration ist optional. Füge eine `docmd.config.json` (oder `.ts` / `.js`) hinzu, wenn du eigene Navigation, Templates, Workspaces, Versionen oder Sprachen brauchst:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Nutze die programmatische API in Node.js-Skripten oder CI-Pipelines (ESM und CommonJS):

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Konfigurationsreferenz →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Node API-Referenz →](https://docs.docmd.io/development/node-api-reference/)**

## Sponsoren

`docmd` steht unter der MIT-Lizenz und wird unabhängig gepflegt. Der Compiler, offizielle Plugins und eigenständige Mikro-Bibliotheken (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) sind Open Source ohne bezahlpflichtige Compiler-Funktionen.

Wenn dein Team auf `docmd` baut, ziehe in Betracht, die Entwicklung auf [GitHub Sponsors](https://github.com/sponsors/docmd-io) zu unterstützen. Sponsoren werden hier und auf [docmd.io](https://docmd.io) genannt.

## Community

* **Dokumentation:** [docs.docmd.io](https://docs.docmd.io)
* **Diskussionen:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Issues:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Mitwirken:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Sicherheit:** [SECURITY.md](.github/SECURITY.md)

## Lizenz

MIT-Lizenz. Details findest du in [LICENSE](LICENSE).
