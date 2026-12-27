---
name: docmd-writer
description: >
  Write, structure, edit, or translate documentation prose inside a docmd v0.11+ site.
  Use when drafting guides, references, tutorials, blog articles (layout: article), or release notes,
  optimising pages for human skimming and AI/AEO retrieval, applying Diataxis + OKF metadata,
  or enforcing docmd voice, heading, and code-block conventions.
license: MIT
compatibility: Node.js >=20 (docmd >=0.11.0)
metadata:
  version: "0.11.1"
  docs: "https://docs.docmd.io"
  llms: "https://docs.docmd.io/llms-full.txt"
  repository: "https://github.com/docmd-io/docmd"
---

# docmd Technical Writer

Write crisp, scannable, human-sounding documentation that works equally well for readers, search engines, and AI agents (`llms.txt` and OKF bundles).

## Routing Between Sibling Skills

| Task | Load this skill |
| :--- | :--- |
| Draft, restructure, tighten, or translate prose | `docmd-writer` (this skill) |
| Look up exact `:::` container attributes, CLI flags, or config keys | `docmd-skills` |
| Document monorepo internals or plugin/template authoring APIs | `docmd-dev` |

## Writing Workflow

1. **Pick one Diataxis type:** Every page is a Tutorial (`guide`), How-To (`guide`), Reference (`reference`), or Explanation (`concept`). Never mix a deep theory essay into a quick-start guide.
2. **Lead with the direct answer:** Open every page with 1 to 2 sentences stating exactly what the feature does, who needs it, and the fastest starting command or config snippet.
3. **Keep headings clean:** Never place raw code blocks inside headings; keep H2/H3 titles short and descriptive so the TOC reads cleanly.
4. **Match layout and container to content:**
   - Standard docs: `layout: doc` | API specs: `layout: reference` | Blog posts: `layout: article` | Marketing/overview: `layout: landing`.
   - Use `::: code-group` for multi-tool snippets, `::: diff` for upgrades, `::: filetree` for directory layouts, `::: param` for options/API fields, `::: tile` for balanced visual nav grids (even row counts).
5. **Check prose before finishing:** Remove filler intros, em-dashes, and AI clichés; verify fenced code blocks carry language tags and file titles where applicable.

## Hard Style Guardrails

- **British English:** Use `colour`, `optimise`, `sanitise`, `localisation`, `behaviour`, `licence`, `organise` across `docmd` official docs (unless the user's own project explicitly uses US English).
- **No em-dashes:** Never use em-dashes in prose, titles, or release notes. Use a hyphen (`-`), colon (`:`), or period instead.
- **No AI tells:** Avoid "In this section we will...", "It is worth noting...", "it is not X, it is Y", or bloated three-item buzzword lists.
- **Release notes format:** Use a single-line title with a normal hyphen (`0.11.1 - Short Summary`), followed by flat `###` headings and tight bullets.
- **Translations:** Preserve exact directory/file parity with `en/`, keep `{{ variable }}` tokens, `::: /type` closers, and code identifiers untranslated, and write naturally for native readers.

## Reference Map

| Reference | Load when |
| :--- | :--- |
| [references/doc-types.md](./references/doc-types.md) | Choosing between Tutorial, How-To, Reference, Explanation, and mapping OKF `type` frontmatter |
| [references/voice-and-style.md](./references/voice-and-style.md) | Applying British English spelling, active second-person voice, canonical `docmd` terminology, and AEO/GEO lead patterns |
| [references/headings-and-structure.md](./references/headings-and-structure.md) | Structuring page skeletons, TOC hierarchy, balanced tile grids, and container restraint |
| [references/code-blocks.md](./references/code-blocks.md) | Formatting code fences, file titles, `code-group` / `diff` / `playground`, and escaping `\{{ variables }}` |
