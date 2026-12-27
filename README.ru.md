<div align="right">
  <sup>
    <a href="./README.md">EN</a> &nbsp;|&nbsp; <a href="./README.de.md">DE</a> &nbsp;|&nbsp; <a href="./README.zh.md">中文</a> &nbsp;|&nbsp; <a href="./README.es.md">ES</a> &nbsp;|&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;|&nbsp; <a href="./README.fr.md">FR</a> &nbsp;|&nbsp; <b>RU</b> &nbsp;|&nbsp; <a href="./README.tr.md">TR</a> &nbsp;|&nbsp; <a href="./README.ar.md">العربية</a>
  </sup>
</div>

<div align="center">

  <a href="https://docmd.io">
    <img src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-logo-dark.png" alt="docmd" width="200" />
  </a>

  <br/>

  <p>
    <b>Документация для людей и ИИ-агентов.</b><br/>
    Открытый компилятор Markdown, создающий статический сайт, офлайн-векторный поиск,<br/>
    <code>llms.txt</code>, графы OKF и локальный IDE MCP-сервер из одного источника.
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@docmd/core"><img src="https://img.shields.io/npm/v/@docmd/core.svg?style=flat-square&color=CB3837" alt="npm version"></a>
    <a href="https://www.npmjs.com/package/@docmd/core?activeTab=versions"><img src="https://img.shields.io/npm/dm/@docmd/core.svg?style=flat-square&color=38bd24" alt="загрузок в месяц"></a>
    <a href="https://github.com/docmd-io/docmd"><img src="https://img.shields.io/github/stars/docmd-io/docmd?style=flat-square&logo=github" alt="звёзды GitHub"></a>
    <a href="https://github.com/docmd-io/docmd/blob/main/LICENSE"><img src="https://img.shields.io/github/license/docmd-io/docmd.svg?style=flat-square&color=A31F34" alt="лицензия MIT"></a>
  </p>

  <p><b>
    <a href="https://docmd.io">Сайт</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io">Документация</a> &nbsp;•&nbsp;
    <a href="https://live.docmd.io">Живой редактор</a> &nbsp;•&nbsp;
    <a href="https://cloud.docmd.io">Cloud Relay</a> &nbsp;•&nbsp;
    <a href="https://docs.docmd.io/blog/">Блог</a> &nbsp;•&nbsp;
    <a href="https://github.com/orgs/docmd-io/discussions">Обсуждения</a>
  </b></p>

  <br/>

  <a href="https://docs.docmd.io">
    <img width="840" alt="Превью документации docmd" src="https://raw.githubusercontent.com/docmd-io/docmd/main/assets/docmd-cover.webp" />
  </a>

</div>

## Быстрый старт

Запустите `docmd` в любой папке с файлами Markdown (требуется **Node.js 20+**):

```bash
npx @docmd/core dev
```

Откройте `http://127.0.0.1:3000`. Маршруты, навигация, поиск и метаданные выводятся напрямую из структуры каталогов.

Сборка для продакшена:

```bash
npx @docmd/core build
```

Статический результат разворачивается на Cloudflare Pages, Vercel, Netlify, GitHub Pages, S3, NGINX, Caddy, Docker или в изолированных средах `file://` (`docmd build --offline`).

### Поручите настройку ИИ-агенту

Загрузите официальные навыки `docmd` и запустите агента разработки одной командой, еще до установки `@docmd/core`:

```bash
npx docmd-skills --claude
```

Предустановленные флаги агентов (работают как с `npx docmd-skills`, так и с `npx @docmd/core`):

```text
--claude | --codex | --gemini | --opencode | --cursor | --copilot | --windsurf | --antigravity
```

Передайте стартовую задачу (`npx docmd-skills --codex "Set up docs"`) или `--raw` для чистой сессии. Используете другого агента? Запустите `npx docmd-skills` (автоматически определяет `.agents/skills`) или `npx docmd-skills <target-dir>`.

<details>
  <summary><b>Глобальная установка и Docker</b></summary>

<br/>

Глобальная установка:

```bash
npm install -g @docmd/core
# или: pnpm add -g @docmd/core
```

Запуск в Docker (точка входа по умолчанию: `docmd serve` с `/healthz`):

```bash
docker run -p 3000:3000 ghcr.io/docmd-io/docmd:latest
```

</details>

## Один источник. Каждая поверхность.

Редактируйте одно дерево Markdown, чтобы за одну сборку скомпилировать все поверхности знаний для людей и машин:

```text
                      ┌─ Web   · Static HTML (0 KB JS), Offline PWA, SEO, RSS
docs/*.md ──▶ docmd ──┼─ Docs  · Layouts, 20 Containers, OpenAPI, Workspaces
                      └─ AI    · Int8 Vector Search, llms.txt, OKF, MCP, RAG
```

**[Читать подробное сравнение с другими инструментами документации →](https://docs.docmd.io/comparison/)**

## Возможности

* **0 КБ клиентского JS-фреймворка:** Компиляция в статический HTML со SPA-навигацией, инкрементальные пересборки быстрее 50 мс через кэш `.docmd/` и сменные движки Markdown на JavaScript (`@docmd/engine-js`), нативном Rust (`@docmd/engine-rust`) или Python (`@docmd/engine-python`).
* **Минималистичный Default UI и расширяемые шаблоны:** Поставляется с чистым Default UI, а также Classic и Summer, сменными цветовыми палитрами и пятью макетами страниц (`doc`, `reference`, `article`, `landing`, `blank`). Шаблоны следуют стандартному контракту npm-пакетов для создания и публикации собственных.
* **20 встроенных контейнеров Markdown:** Выноски (с псевдонимами VitePress и Docusaurus), группы кода, diff-блоки, деревья файлов, параметры API, цветовые блоки, карточки-превью, вкладки, шаги, диаграммы Mermaid, блоги с RSS/Atom и интерактивная консоль OpenAPI 3.x.
* **Приватный офлайн-поиск и нативный ИИ-стек:** Гибридный поиск BM25 + векторы Int8 в браузере (клиент `3,2 КБ`), потоки `llms.txt` и `llms-full.txt`, YAML-графы Open Knowledge Format (OKF), локальный stdio и HTTP MCP-сервер (`search_docs`, `read_doc`, `list_docs`, `validate_docs`, `get_llms_context`) и `docmd skills`.
* **Для масштаба и автономной доставки:** Мультипроектные рабочие пространства со сгруппированным переключателем, версионирование с тегами, локализация i18n с поддержкой RTL и резервными страницами, автономные сборки `file://` (`--offline`) и глубокий аудит `docmd doctor` на базе `lite-audit`.

**[Изучить шаблоны и разработку собственных →](https://docs.docmd.io/development/building-templates/)**

## CLI

| Команда | Описание |
| :--- | :--- |
| `docmd dev` | Запуск локального сервера разработки с живой перезагрузкой |
| `docmd build` | Сборка статического сайта, поискового индекса и ИИ-поверхностей |
| `docmd serve` | Однократная сборка и продакшен-сервер с `/healthz`, опциональным HTTP MCP и Actions |
| `docmd doctor` | Аудит конфигурации, битых ссылок, ассетов, утечек секретов и безопасности (`--fix`) |
| `docmd skills` | Установка и управление официальными навыками ИИ-агентов |
| `docmd live` | Запуск браузерного редактора Live Editor |
| `docmd mcp` | Запуск сервера Model Context Protocol через локальный stdio |
| `docmd migrate` | Миграция с 20 поддерживаемых платформ документации (`--auto`, `--dry-run`) |
| `docmd deploy` | Генерация пресетов для Cloudflare, Vercel, Netlify, GitHub Pages, Docker, NGINX и Caddy |
| `docmd add / remove` | Установка или удаление плагинов и шаблонов |
| `docmd init / validate / stop` | Создание конфига, проверка ссылок или остановка фоновых серверов |

**[Смотреть все команды CLI →](https://docs.docmd.io/reference/cli-commands/)**

## Плагины

Базовые плагины встроены; дополнительные устанавливаются по запросу командой `docmd add <name>`.

| Плагин | Уровень | Назначение |
| :--- | :---: | :--- |
| `search` | Core | Офлайн-поиск BM25 и семантический векторный поиск Int8 |
| `ai` | Core | RAG-ассистент с цитированием через локальную Ollama, свой бэкенд или Cloud Relay |
| `openapi` | Core | Справочные страницы OpenAPI 3.x и интерактивная API-консоль |
| `mermaid` | Core | Рендеринг диаграмм с ленивой загрузкой без лишней нагрузки |
| `llms` / `okf` | Core | `llms.txt`, `llms-full.txt` и пакеты Open Knowledge Format |
| `seo` / `sitemap` / `analytics` | Core | Open Graph, канонические URL, `sitemap.xml` и 8 сервисов аналитики |
| `git` | Core | История коммитов, авторы и время последнего обновления |
| `playground` | Optional | Интерактивные песочницы кода прямо в браузере |
| `mdx` | Optional | Статически компилируемый синтаксис JSX-контейнеров в Markdown |
| `math` | Optional | Математическая вёрстка KaTeX и LaTeX |
| `pwa` | Optional | Манифест Progressive Web App и офлайн service worker |
| `threads` | Optional | Встроенные обсуждения в документации *(от @svallory)* |

**[Создать собственный плагин →](https://docs.docmd.io/development/building-plugins/)**

## ИИ-ассистент и Cloud Relay

Встроенный RAG-ассистент отвечает на вопросы строго по вашей документации и ссылается на точные фрагменты. Подключите его к локальному экземпляру Ollama или своему бэкенду либо используйте **Cloud Relay** для зашифрованного BYOK-стриминга на статическом хостинге без раскрытия API-ключей в браузере:

```text
┌───────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────┐
│ Your Docs │─▶│ @docmd/plugin-ai │─▶│ Ollama / Cloud Relay │─▶│ AI Provider │
└───────────┘  └──────────────────┘  └──────────────────────┘  └─────────────┘
```

Cloud Relay бесплатен с вашим собственным ключом провайдера; использование моделей оплачивается напрямую выбранному вами ИИ-провайдеру.

**[Настроить Cloud Relay →](https://cloud.docmd.io)** &nbsp;•&nbsp; **[Читать документацию ИИ-ассистента →](https://docs.docmd.io/plugins/ai/)**

## Миграция

Перенесите существующий сайт документации с любой из **20 поддерживаемых платформ**, сохранив файлы Markdown, статические ассеты и URL:

```bash
# Автоматически определить платформу в текущем каталоге
npx @docmd/core migrate --auto

# Или явно указать флаг платформы (добавьте --dry-run для предпросмотра)
npx @docmd/core migrate --<platform>
```

Поддерживаемые флаги: `--docusaurus`, `--mintlify`, `--mkdocs`, `--vitepress`, `--starlight`, `--gitbook`, `--nextra`, `--fumadocs`, `--vocs`, `--rspress`, `--docsify`, `--mdbook`, `--hugo`, `--readme`, `--fern`, `--redocly`, `--vuepress`, `--docus`, `--jekyll`, `--github-wiki`.

**[Читать руководство по миграции →](https://docs.docmd.io/migration/overview/)**

## Конфигурация и API

Конфигурация необязательна. Добавьте `docmd.config.json` (или `.ts` / `.js`), когда понадобятся своя навигация, шаблоны, рабочие пространства, версии или языки:

```json
{
  "title": "My Project",
  "url": "https://docs.myproject.com",
  "src": "./docs",
  "out": "./dist"
}
```

Используйте программный API в скриптах Node.js или CI-пайплайнах (ESM и CommonJS):

```js
import { build } from '@docmd/core';

await build('./docmd.config.json', { isDev: false });
```

**[Справочник конфигурации →](https://docs.docmd.io/configuration/overview/)** &nbsp;•&nbsp; **[Справочник Node API →](https://docs.docmd.io/development/node-api-reference/)**

## Спонсоры

`docmd` распространяется по лицензии MIT и поддерживается независимо. Компилятор, официальные плагины и автономные микробиблиотеки (`lite-template`, `lite-matter`, `lite-hl`, `lite-mdx`, `lite-audit`, `embed-lite`, `aiplug`) открыты и не имеют платных ограничений в компиляторе.

Если ваша команда полагается на `docmd`, вы можете [поддержать разработку на GitHub](https://github.com/sponsors/docmd-io). Спонсоры указываются здесь и на [docmd.io](https://docmd.io).

## Сообщество

* **Документация:** [docs.docmd.io](https://docs.docmd.io)
* **Обсуждения:** [GitHub Discussions](https://github.com/orgs/docmd-io/discussions)
* **Задачи и ошибки:** [GitHub Issues](https://github.com/docmd-io/docmd/issues)
* **Участие в разработке:** [CONTRIBUTING.md](.github/CONTRIBUTING.md)
* **Безопасность:** [SECURITY.md](.github/SECURITY.md)

## Лицензия

Лицензия MIT. Подробности в файле [LICENSE](LICENSE).
