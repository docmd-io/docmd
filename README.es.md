<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <b>ES</b> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <a href="./README.ru.md">RU</a> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>Documentación para humanos y agentes de IA.</b><br/>
    Compilador Markdown de código abierto que genera sitios estáticos, búsqueda vectorial offline,<br/>
    <code>llms.txt</code>, grafos OKF y un servidor MCP local desde una sola fuente.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="descargas mensuales"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="estrellas en GitHub"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="licencia MIT"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Sitio web</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Documentación</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Editor en vivo</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Blog</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Debates</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="Vista previa de la documentación de docmd" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Inicio rápido

Ejecuta `docmd` en cualquier carpeta de archivos Markdown (requiere **Node.js 20+**):

```bash
npx @docmd/core dev
```

Abre `http://127.0.0.1:3000`. Las rutas, la navegación, la búsqueda y los metadatos se deducen directamente de la estructura de carpetas.

Compilar para producción:

```bash
npx @docmd/core build
```

Despliega la salida estática en Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker o entornos aislados `file://` (`docmd build --offline`).

### Deja que tu agente de IA lo configure

Carga las skills oficiales de `docmd` y lanza tu agente de código en un solo comando, incluso antes de instalar `@docmd/core`:

```bash
npx docmd-skills --claude
```

Flags predefinidos de agentes (funcionan tanto con `npx docmd-skills` como con `npx @docmd/core`):

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Pasa una tarea inicial (`npx docmd-skills --codex "Set up docs"`) o `--raw` para una sesión en blanco. ¿Usas otro agente? Ejecuta `npx docmd-skills` (detecta automáticamente `.agents/skills`) o `npx docmd-skills <target-dir>`.

<details>
  <summary><b>Instalación global y Docker</b></summary>

<br/>

Instalación global:

```bash
npm install -g @docmd/core
# o: pnpm add -g @docmd/core
```

Ejecutar con Docker (`docmd serve` es el punto de entrada por defecto con `/healthz`):

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## Una fuente. Cada superficie.

Edita un único árbol Markdown para compilar todas las superficies de conocimiento para personas y máquinas en una sola compilación:

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Leer la comparativa completa con otras herramientas de documentación →](https://docs.docmd.io/comparison/)**

## Capacidades

* **0 KB de framework JS en el cliente:** Compila a HTML estático con navegación SPA, recompilaciones incrementales en menos de 50 ms mediante caché `.docmd/` y motores Markdown intercambiables en JavaScript (`@docmd/engine-js`), Rust nativo (`@docmd/engine-rust`) o Python (`@docmd/engine-python`).
* **Default UI minimalista y plantillas extensibles:** Incluye una Default UI limpia junto con Classic y Summer, paletas de colores intercambiables y cinco layouts de página (`doc`, `reference`, `article`, `landing`, `blank`). Las plantillas siguen un contrato estándar de paquete npm para que puedas crear y publicar las tuyas.
* **20 contenedores Markdown integrados:** Callouts (con alias de VitePress y Docusaurus), grupos de código, diffs, árboles de archivos, parámetros de API, bloques de color, tarjetas de vista previa, pestañas, pasos, diagramas Mermaid, índices de blog con feeds RSS/Atom y una consola API interactiva OpenAPI 3.x.
* **Búsqueda offline privada y stack nativo de IA:** Búsqueda híbrida BM25 + vectores Int8 en el navegador (cliente de `3.2 KB`), flujos `llms.txt` y `llms-full.txt`, grafos YAML de Open Knowledge Format (OKF), servidor MCP local por stdio y HTTP (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`) y `docmd skills`.
* **Preparado para escalar y entrega offline:** Workspaces multiproyecto con selectores agrupados, documentación versionada con etiquetas, i18n con soporte RTL y páginas de respaldo, compilaciones autónomas `file://` (`--offline`) y auditoría profunda con `docmd doctor` impulsada por `lite-audit`.

**[Explorar plantillas y cómo crear las tuyas →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Comando | Descripción |
| :--- | :--- |
| `docmd dev` | Inicia el servidor de desarrollo local con recarga en vivo |
| `docmd build` | Compila el sitio estático, el índice de búsqueda y las superficies de IA |
| `docmd serve` | Compila una vez y sirve en producción con `/healthz`, MCP HTTP opcional y acciones |
| `docmd doctor` | Audita configuración, enlaces rotos, activos, secretos filtrados y seguridad (`--fix`) |
| `docmd skills` | Instala o gestiona las skills oficiales para agentes de código |
| `docmd live` | Inicia el Editor en vivo en el navegador |
| `docmd mcp` | Ejecuta el servidor Model Context Protocol por stdio local |
| `docmd migrate` | Migra desde 20 plataformas de documentación compatibles (`--auto`, `--dry-run`) |
| `docmd deploy` | Genera presets para Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX o Caddy |
| `docmd add / remove` | Instala o elimina plugins y plantillas |
| `docmd init / validate / stop` | Crea configuración, valida enlaces o detiene servidores en segundo plano |

**[Ver todos los comandos de la CLI →](https://docs.docmd.io/reference/cli-commands/)**

## Plugins

Los plugins principales vienen integrados; los opcionales se instalan bajo demanda con `docmd add <name>`.

| Plugin | Nivel | Propósito |
| :--- | :---: | :--- |
| `search` | Core | Búsqueda offline BM25 y vectorial semántica Int8 |
| `ai` | Core | Asistente RAG con citas vía Ollama local, backend propio o Cloud Relay |
| `openapi` | Core | Páginas de referencia OpenAPI 3.x y consola API interactiva |
| `mermaid` | Core | Renderizado de diagramas con carga diferida sin sobrecarga |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt` y paquetes Open Knowledge Format |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, URLs canónicas, `sitemap.xml` y 8 proveedores de analítica |
| `git` | Core | Historial de commits, colaboradores y marcas de última actualización |
| `playground` | Opcional | Entornos interactivos de código en el navegador |
| `mdx` | Opcional | Sintaxis de contenedores JSX compilada estáticamente en Markdown |
| `math` | Opcional | Tipografía matemática con KaTeX y LaTeX |
| `pwa` | Opcional | Manifiesto Progressive Web App y service worker offline |
| `threads` | Opcional | Discusiones en línea sobre la documentación *(por @svallory)* |

**[Construye tu propio plugin →](https://docs.docmd.io/development/building-plugins/)**

## Asistente de IA y Cloud Relay

El asistente RAG integrado responde preguntas basándose directamente en tu documentación y citando los pasajes exactos. Conéctalo a una instancia local de Ollama o a tu propio backend, o usa **Cloud Relay** para transmisión BYOK cifrada en sitios estáticos sin exponer claves API en el navegador:

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay es gratuito con tu propia clave de proveedor; el consumo del modelo lo factura directamente el proveedor de IA que elijas.

**[Configurar Cloud Relay →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[Leer la documentación del Asistente de IA →](https://docs.docmd.io/plugins/ai/)**

## Migración

Migra un sitio de documentación existente desde cualquiera de las **20 plataformas compatibles** manteniendo intactos tus archivos Markdown, activos estáticos y URLs:

```bash
# Detectar automáticamente la plataforma en el directorio actual
npx @docmd/core migrate --auto

# O indicar explícitamente el flag de plataforma (añade --dry-run para previsualizar)
npx @docmd/core migrate --<platform>
```

Flags compatibles: `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Leer la guía de migración →](https://docs.docmd.io/migration/overview/)**

## Configuración y API

La configuración es opcional. Agrega `docmd.config.json` (o `.ts` / `.js`) cuando necesites navegación personalizada, plantillas, workspaces, versiones o idiomas:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Usa la API programática en scripts de Node.js o pipelines de CI (ESM y CommonJS):

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Referencia de configuración →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Referencia de Node API →](https://docs.docmd.io/development/node-api-reference/)**

## Patrocinadores

`docmd` tiene licencia MIT y se mantiene de forma independiente. El compilador, los plugins oficiales y las microbibliotecas independientes (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) son de código abierto sin funciones de compilador bloqueadas por pago.

Si tu equipo depende de `docmd`, considera [patrocinar el desarrollo en GitHub](https://github.com/sponsors/docmd-io). Los patrocinadores se reconocen aquí y en [docmd.io](https://docmd.io).

## Comunidad

* **Documentación:** [docs.docmd.io](https://docs.docmd.io)
* **Debates:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Incidencias:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Contribuir:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Seguridad:** [SECURITY.md](.github/SECURITY.md)

## Licencia

Licencia MIT. Consulta [LICENSE](LICENSE) para más detalles.
