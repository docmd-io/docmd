---
title: Voice and Style
description: British English spelling rules, zero em-dashes policy, active second-person voice, AEO/GEO direct-answer leads, flat release notes, canonical docmd v0.11.1 terminology, and 13-locale translation guidance.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Voice and Style

`docmd` documentation uses **British English**, active voice, second person, present tense, and **zero em-dashes**. The voice is direct, economical, and written for an intelligent reader who would rather ship than read filler.

## Spelling (British English)

Use British spelling across all official `docmd` prose (unless writing inside a user project that explicitly standardises on US English).

| American | British |
| --- | --- |
| color | colour |
| behavior | behaviour |
| organize | organise |
| realize | realise |
| normalize | normalise |
| initialize | initialise |
| optimize | optimise |
| sanitize | sanitise |
| localization | localisation |
| customization | customisation |
| center | centre |
| customize | customise |
| favor | favour |
| license (noun) | licence (noun); license (verb) |
| program (general) | programme (general); program (computing) |

**Computing & Identifier Exception**: Preserve exact US spelling inside code blocks, config keys, CSS properties, and CLI flags (`color:#2563eb`, `normalizeInternalHref`, `align:center`, `organization` in `plugins.seo`). Apply British spelling in prose only.

## Punctuation: Zero Em-Dashes (U+2014)

Never use em-dashes (U+2014) in prose, headings, tables, frontmatter descriptions, or release notes. Replace them with:
- A **colon (`:`)** when introducing an explanation or list.
- A **period (`.`)** to split long sentences into two crisp statements.
- A **normal hyphen (`-`)** for compound modifiers or release note titles (`0.11.1 - Short Summary`).
- **Parentheses `(...)`** for brief inline clarifications.

## Voice and Tense

- **Active voice.** "Run `npx @docmd/core build`." (Not "The build can be run with...").
- **Second person.** Address the reader as `you`. Avoid `we` except in tutorials where a narrator walks directly alongside the reader.
- **Present tense.** "The build outputs `site/`." (Not "The build will output...").
- **Imperative for steps.** "Add the plugin to `plugins` in `docmd.config.js`." (Not "You can add the plugin to...").

## AEO/GEO Direct-Answer Leads

Open every page and major H2 section with a direct answer:
- **Page opening**: 1 to 2 sentences stating what the feature does, who needs it, and the fastest starting command or config option.
- **Paragraph opening**: Put the core fact in the first sentence so skimmers, search snippets, and AI retrieval engines (`llms.txt`, OKF) get a complete answer immediately.

## Sentence & Paragraph Rules

- One idea per sentence. Aim for under 25 words; split any sentence over 30 words.
- Lead with the subject. Avoid "There is / There are" openings.
- Cut hedging ("might", "perhaps", "in some cases") unless uncertainty is real and consequential.
- Cut AI tells and filler: never write "It is worth noting that", "As mentioned earlier", "In this section we will", "Simply put", "it is not X, it is Y", or bloated three-item buzzword lists.
- Keep paragraphs to 2 to 4 sentences (one-line paragraphs are fine right under headings). If you need "however", "additionally", or "moreover" to glue ideas together, split the paragraph.

## Release Notes Style

Write release notes with a single-line version title separated by a normal hyphen (`0.11.1 - Short Summary`), followed by flat `###` headings (`### Highlights`, `### Fixes`, `### Breaking Changes`) and tight bullets. Keep each bullet to one concrete change.

## Canonical `docmd 0.11.1` Terminology

Use the exact project names and terms:

- `docmd.config.js` (or `docmd.config.ts` / `docmd.config.json`): the site configuration file.
- `docmd.workspace.js`: the multi-project workspace configuration file.
- `docs/`: default source directory (`src`).
- `public/`: root static files copied verbatim to `site/`.
- `assets/`: project assets directory copied to `site/assets/`.
- `site/`: default build output directory (`out`).
- `.docmd/`: local cache, incremental build state, and `ProjectStore` directory.
- `npx @docmd/core <command>` or `docmd <command>`: CLI commands (`init`, `dev`, `build`, `serve`, `doctor`, `validate`, `migrate`, `live`, `mcp`, `skills`, `add`, `remove`, `deploy`, `stop`).
- `@docmd/core`, `@docmd/api`, `@docmd/runtime`, `@docmd/parser`, `@docmd/ui`, `@docmd/skills`, `@docmd/live`: core framework packages.
- `@docmd/template-classic`, `@docmd/template-summer`: official external templates (Default Template v2 and its 7 palettes ship inside `@docmd/ui`; `@docmd/themes` is retired).
- `@docmd/plugin-okf`, `@docmd/plugin-playground`, `@docmd/plugin-mdx`, `@docmd/plugin-ai`, `@docmd/plugin-search`, `@docmd/plugin-threads`, `@docmd/plugin-iconify`, `@docmd/plugin-math`, `@docmd/plugin-pwa`: official plugin package names.
- Built-in v0.11 containers: `code-group`, `diff`, `filetree`, `param`, `tile`, `blogs`, `icon /:::`, `callout`, `tabs`, `steps`, `cards`, `button`, `tag`, `embed`, `tip`, `playground`.
- `OKF` (Open Knowledge Framework), `MCP` (Model Context Protocol), `AEO` / `GEO`, `RAG`, `SPA`, `MDX`, `BYOK`: keep all-caps acronyms consistent; expand once on first use if helpful.

When a project term has a common synonym readers search for, mention the synonym once in parentheses near the first use, then stick to the canonical term.

## Translation Guidelines (13 Built-In UI Locales)

`docmd 0.11.1` ships 13 built-in UI locales: `en`, `es`, `fr`, `de`, `ja`, `zh`, `zh-TW`, `hi`, `ko`, `ru`, `tr`, `ar`, and `pt-BR`.

When translating documentation:
- Preserve exact directory, filename, and heading-structure parity with `en/`.
- Keep `{{ variable }}` tokens, `::: /type` closers, frontmatter keys, CLI commands, and code identifiers untranslated.
- Keep file titles on all file-specific code blocks.
- Write naturally for native speakers rather than translating English idioms word for word.

## Inclusive Language

- Use **they** as the singular pronoun. Avoid "he or she".
- Use neutral nouns: `developer`, `user`, `reader`, `contributor`, `operator`.
- Avoid disability metaphors (`cripple`, `blind to`, `deaf to`) and violent metaphors (`kill`, `shoot down`, `nuke`; prefer `stop`, `terminate`, `reject`, `remove`).
- Prefer plain, clear vocabulary accessible to non-native English readers.

## Links and References

- Link descriptive phrases, never "click here" or "this page".
- Make link text meaningful out of context for search results, screen readers, and hover previews.
- Point internal doc references to canonical paths without repeating raw URLs in prose.

## What to Avoid

- **Marketing hype.** Cut "Supercharge your docs!" or "Blazing fast!" The documentation does not need to sell the product.
- **Apologies.** Cut "Sorry, but...", "Unfortunately...", "It is not possible to...". State the constraint and the supported path directly.
- **Self-reference.** Minimise "This guide", "this page", and "the following example".
- **Emojis.** Never use emojis in headings or body prose (only inside code blocks when showing literal terminal output). Use `::: icon <name> /:::` if an inline UI icon is genuinely needed.
- **Exclamation marks.** Avoid them in technical prose (at most one in a major release announcement).

## Quick Checklist

Before committing prose, verify:

- [ ] British spelling throughout prose (with exact US identifiers preserved inside code/config).
- [ ] Zero em-dashes (U+2014) anywhere in frontmatter, headings, tables, or body prose.
- [ ] Direct-answer opening lead (1 to 2 sentences) at the top of the page.
- [ ] Active voice, present tense, second person (`you`), and no sentences over 30 words.
- [ ] No filler phrases or AI tells ("It is worth noting", "Simply put", "it is not X, it is Y").
- [ ] One idea per paragraph, with a standalone first sentence.
- [ ] Canonical `docmd 0.11.1` package, container, and CLI terminology.
- [ ] Release notes use `X.Y.Z - Summary` and flat `###` headings.
- [ ] Inclusive, neutral language with no emojis in prose.
