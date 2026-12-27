<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <b>FR</b> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>Documentation pour les humains et les agents IA.</b><br/>
    Compilateur Markdown open source générant sites statiques, recherche vectorielle hors ligne,<br/>
    <code>llms.txt</code>, graphes OKF et serveur MCP local depuis une seule source.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="téléchargements mensuels"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="étoiles GitHub"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="licence MIT"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Site web</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Documentation</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Éditeur en direct</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Blog</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Discussions</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="Aperçu de la documentation docmd" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Démarrage rapide

Exécutez `docmd` dans n'importe quel dossier de fichiers Markdown (nécessite **Node.js 20+**) :

```bash
npx @docmd/core dev
```

Ouvrez `http://127.0.0.1:3000`. Les routes, la navigation, la recherche et les métadonnées sont déduites directement de votre arborescence.

Compiler pour la production :

```bash
npx @docmd/core build
```

Déployez le site statique sur Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker ou dans des environnements isolés `file://` (`docmd build --offline`).

### Laissez votre agent IA tout configurer

Chargez les skills officielles de `docmd` et lancez votre agent de code en une seule commande, avant même d'installer `@docmd/core` :

```bash
npx docmd-skills --claude
```

Options d'agents prédéfinies (fonctionnent avec `npx docmd-skills` et `npx @docmd/core`) :

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Passez une tâche de départ (`npx docmd-skills --codex "Set up docs"`) ou `--raw` pour une session vierge. Vous utilisez un autre agent ? Exécutez `npx docmd-skills` (détecte automatiquement `.agents/skills`) ou `npx docmd-skills <target-dir>`.

<details>
  <summary><b>Installation globale et Docker</b></summary>

<br/>

Installation globale :

```bash
npm install -g @docmd/core
# ou : pnpm add -g @docmd/core
```

Exécuter avec Docker (`docmd serve` est le point d'entrée par défaut avec `/healthz`) :

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## Une source. Chaque surface.

Modifiez une seule arborescence Markdown pour compiler toutes les surfaces de connaissance humaines et machine en une seule passe :

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Lire la comparaison complète avec d'autres outils de documentation →](https://docs.docmd.io/comparison/)**

## Capacités

* **0 Ko de framework JS côté client :** Compile en HTML statique avec navigation SPA, reconstructions incrémentales sous 50 ms via le cache `.docmd/` et moteurs Markdown interchangeables en JavaScript (`@docmd/engine-js`), Rust natif (`@docmd/engine-rust`) ou Python (`@docmd/engine-python`).
* **Default UI minimaliste et templates extensibles :** Livré avec une Default UI épurée aux côtés de Classic et Summer, palettes de couleurs commutables et cinq layouts de page (`doc`, `reference`, `article`, `landing`, `blank`). Les templates suivent un contrat npm standard pour créer et publier les vôtres.
* **20 conteneurs Markdown intégrés :** Callouts (avec alias VitePress et Docusaurus), groupes de code, diffs, arborescences de fichiers, paramètres API, nuanciers, tuiles d'aperçu, onglets, étapes, diagrammes Mermaid, index de blog avec flux RSS/Atom et console interactive OpenAPI 3.x.
* **Recherche hors ligne privée et stack IA natif :** Recherche hybride BM25 + vecteurs Int8 dans le navigateur (client de `3,2 Ko`), flux `llms.txt` et `llms-full.txt`, graphes YAML Open Knowledge Format (OKF), serveur MCP local stdio et HTTP (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`) et `docmd skills`.
* **Conçu pour l'échelle et la livraison hors ligne :** Espaces de travail multi-projets avec sélecteurs groupés, documentation versionnée avec tags, i18n multilingue avec RTL et pages de repli, builds autonomes `file://` (`--offline`) et audit complet via `docmd doctor` propulsé par `lite-audit`.

**[Explorer les templates et leur création →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Commande | Description |
| :--- | :--- |
| `docmd dev` | Démarre le serveur local avec rechargement en direct |
| `docmd build` | Compile le site statique, l'index de recherche et les surfaces IA |
| `docmd serve` | Compile une fois et sert en production avec `/healthz`, MCP HTTP optionnel et actions |
| `docmd doctor` | Audite configuration, liens cassés, assets, secrets exposés et sécurité (`--fix`) |
| `docmd skills` | Installe ou gère les skills officielles pour agents de code |
| `docmd live` | Lance l'Éditeur en direct dans le navigateur |
| `docmd mcp` | Exécute le serveur Model Context Protocol via stdio local |
| `docmd migrate` | Migre depuis 20 plateformes de documentation prises en charge (`--auto`, `--dry-run`) |
| `docmd deploy` | Génère des presets pour Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX ou Caddy |
| `docmd add / remove` | Installe ou supprime des plugins et templates |
| `docmd init / validate / stop` | Initialise la config, valide les liens ou arrête les serveurs en arrière-plan |

**[Voir toutes les commandes CLI →](https://docs.docmd.io/reference/cli-commands/)**

## Plugins

Les plugins principaux sont intégrés ; les plugins optionnels s'installent à la demande avec `docmd add <name>`.

| Plugin | Niveau | Rôle |
| :--- | :---: | :--- |
| `search` | Core | Recherche hors ligne BM25 et vectorielle sémantique Int8 |
| `ai` | Core | Assistant RAG sourcé via Ollama local, backend propre ou Cloud Relay |
| `openapi` | Core | Pages de référence OpenAPI 3.x et console API interactive |
| `mermaid` | Core | Rendu de diagrammes avec chargement différé sans surcoût |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt` et paquets Open Knowledge Format |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, URL canoniques, `sitemap.xml` et 8 fournisseurs d'analytique |
| `git` | Core | Historique des commits, contributeurs et dates de mise à jour |
| `playground` | Optionnel | Bacs à sable de code interactifs dans le navigateur |
| `mdx` | Optionnel | Syntaxe de conteneurs JSX compilée statiquement dans Markdown |
| `math` | Optionnel | Composition mathématique KaTeX et LaTeX |
| `pwa` | Optionnel | Manifeste Progressive Web App et service worker hors ligne |
| `threads` | Optionnel | Discussions en ligne dans la documentation *(par @svallory)* |

**[Construire votre propre plugin →](https://docs.docmd.io/development/building-plugins/)**

## Assistant IA & Cloud Relay

L'assistant RAG intégré répond aux questions en s'appuyant directement sur votre documentation et cite les passages exacts. Connectez-le à une instance locale d'Ollama ou à votre propre backend, ou utilisez **Cloud Relay** pour le streaming BYOK chiffré sur hébergement statique sans exposer de clés API dans le navigateur :

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay est gratuit avec votre propre clé fournisseur ; la consommation du modèle est facturée directement par le fournisseur IA choisi.

**[Configurer Cloud Relay →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[Lire la documentation de l'Assistant IA →](https://docs.docmd.io/plugins/ai/)**

## Migration

Transférez un site de documentation existant depuis l'une des **20 plateformes prises en charge** tout en conservant vos fichiers Markdown, vos assets statiques et vos URL :

```bash
# Détecter automatiquement la plateforme dans le dossier courant
npx @docmd/core migrate --auto

# Ou indiquer un flag de plateforme explicitement (--dry-run pour prévisualiser)
npx @docmd/core migrate --<platform>
```

Flags pris en charge : `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Lire le guide de migration →](https://docs.docmd.io/migration/overview/)**

## Configuration & API

La configuration est optionnelle. Ajoutez `docmd.config.json` (ou `.ts` / `.js`) lorsque vous avez besoin de personnaliser la navigation, les templates, les workspaces, les versions ou les langues :

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Utilisez l'API programmatique dans vos scripts Node.js ou pipelines CI (ESM et CommonJS) :

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Référence de configuration →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Référence de l'API Node →](https://docs.docmd.io/development/node-api-reference/)**

## Sponsors

`docmd` est sous licence MIT et maintenu de manière indépendante. Le compilateur, les plugins officiels et les micro-bibliothèques autonomes (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) sont open source sans fonctionnalités de compilation payantes.

Si votre équipe s'appuie sur `docmd`, envisagez de [sponsoriser le développement sur GitHub](https://github.com/sponsors/docmd-io). Les sponsors sont crédités ici et sur [docmd.io](https://docmd.io).

## Communauté

* **Documentation :** [docs.docmd.io](https://docs.docmd.io)
* **Discussions :** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Issues :** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Contribuer :** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Sécurité :** [SECURITY.md](.github/SECURITY.md)

## Licence

Licence MIT. Voir [LICENSE](LICENSE) pour plus de détails.
