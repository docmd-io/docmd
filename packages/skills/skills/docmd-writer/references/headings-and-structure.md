---
title: Headings and Structure
description: Universal docmd page skeleton, AEO/GEO direct-answer leads, clean TOC heading hierarchy, balanced tile grids, flat release notes, v0.11 containers (tile, param, filetree, blogs, icon), and translation anchor stability.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Headings and Structure

Every `docmd` page follows a **universal skeleton**. Pages that drift from it become harder to navigate, harder to translate across the 13 built-in UI locales (including `pt-BR`), harder for AI agents (`okf` / `llms.txt`) to chunk, and slower for humans to skim.

## The Universal Skeleton

```text
H1  Page title (from frontmatter title)
    Direct-answer lead   : 1 to 2 sentences stating what this is, who needs it, and the fastest starting point
    Prerequisites        : verifiable bullet list (tutorials and how-to guides only)
    Body                 : self-contained H2 sections
    Next steps           : only when pointing to non-adjacent pages
```

### Direct-Answer Lead (AEO/GEO Orientation)

Place 1 to 2 direct sentences right under the H1. Answer immediately:

- What does this feature or page cover?
- Who needs it?
- What is the fastest starting command, config key, or expected outcome?

For tutorials, state the concrete **outcome** before prerequisites so the reader knows what they will have built by the end. Avoid throat-clearing openings such as "In this section we will explore...".

### Prerequisites

List what the reader needs before starting. For tutorials, make every item concrete and verifiable: `Node.js >= 20`, an initialised `docmd.config.js`, a running terminal. For how-to guides, keep it to one or two assumed states. For reference pages, skip prerequisites unless a specific runtime dependency is required.

Use a bullet list, not prose.

### Body

Structure the body as **self-contained H2 sections**. Every H2 section must make sense if a reader lands on it directly via a deep link, semantic search result (`@docmd/plugin-search`), or AI retrieval chunk.

Rules for the body:

- **One H2 per concept.** Do not split one concept across two H2s, and do not bundle two unrelated concepts under one H2.
- **H2 sections stand alone.** A reader arriving via `#anchor` should not have to scroll up to understand the subject.
- **H3 and below are in-section structure.** Use H3 to break a long H2 into scannable subsections, never as an independent topic detached from its parent H2.
- **No "Introduction" or "Overview" H2.** That belongs in the opening lead directly below the H1.

### Next Steps

Include a short list of links only when pointing to **non-adjacent** pages. Adjacent navigation (`navigation.prevNext`) is rendered automatically at the bottom of every page, so duplicating the next sidebar item wastes space.

Add "Next steps" only for genuine jumps:
- A conceptual jump (finished a tutorial, link to a related how-to guide).
- A reference jump (finished a how-to, link to the API or config reference).
- A topic jump (finished an explanation, link to an adjacent feature).

## Heading Hierarchy

- **H1**: exactly one per page. Let `docmd` render the H1 from frontmatter `title:` (or write a single matching `# Heading` if the repository convention requires explicit H1s; never include multiple H1s).
- **H2**: major sections of the page. Two to six per page is the sweet spot. More than eight signals that the page should be split.
- **H3**: subsections inside an H2, or flat section headings in release notes (`### Highlights`, `### Fixes`, `### Breaking Changes`).
- **H4 and below**: use sparingly. Reaching for H4 usually means the parent H2 is too broad.
- **Never put raw code blocks inside headings**, and avoid trailing punctuation or em-dashes in heading titles so the right-rail TOC reads cleanly.

| Good | Bad |
| --- | --- |
| `## Install the CLI` | `## Installation` |
| `## Configure navigation` | `## How to configure the navigation in docmd.config.js` |
| `## Troubleshoot missing assets` | `## Troubleshooting missing assets issues` |

## Page Length

A page is a unit of one idea. When a page wants to cover two ideas, split it.

Practical limits:

- **Reference page**: as long as the API or config surface requires. Tables, `openapi` blocks, `::: param` blocks, and code fences do not cause the same fatigue as dense prose.
- **How-to page**: short. Under 600 words of prose is typical. If longer, the goal is too broad.
- **Tutorial**: moderate. Keep it focused on the walk-through without tangents.
- **Explanation**: moderate to long. Architectural trade-offs earn their length.

If prose grows past 1,500 words, split the page along natural concept boundaries.

## Lists, Tables, Balanced Tile Grids & v0.11 Containers

### Lists

- **Ordered lists** (or `::: steps`) for sequences where order matters.
- **Unordered lists** for unordered sets (prerequisites, options, attributes).
- **One item, one line** where possible. If an item requires a full paragraph, promote it to an H3 subsection.

### Tables & `::: param`

- Use tables when presenting 3 or more parallel items with consistent attributes (CLI flags, status codes, capability matrices). Put the identifier first, type/default next, description third, and example last.
- Avoid tables for two-item comparisons; write a concise paragraph instead.
- Use **`::: param` / `::: /param`** in API and configuration references to document individual options with explicit types, defaults, and required markers cleanly.

### Balanced Tile Grids (`::: tile`)

Use `::: tile` grids for visual navigation hubs and landing pages (`layout: landing` or section indexes):

- **Keep rows balanced**: match item counts to your column layout (for example, 2, 4, or 6 tiles in a 2-column grid; 3 or 6 tiles in a 3-column grid). Avoid orphan single tiles dangling on the final row.
- Keep tile titles to 2 to 4 words and descriptions to one crisp sentence.
- Pair tiles with built-in icons or self-closing `::: icon name /:::` markers sparingly for quick visual scanning.

### Structural v0.11 Containers (`filetree`, `blogs`, `icon /:::`)

- **`::: filetree` / `::: /filetree`**: Use for repository layouts, template structures, and workspace trees instead of raw ASCII box-drawing blocks.
- **`::: blogs` / `::: /blogs`**: Use on blog index pages to render article cards sourced from `layout: article` posts automatically.
- **`::: icon <name> /:::`**: Use self-closing inline icons when referencing a specific UI button or indicator (never as decorative emojis in prose or headings).
- **`::: code-group` and `::: diff`**: See [code-blocks.md](./code-blocks.md) for grouped multi-tool snippets and before/after upgrade diffs.

### Callouts (`::: callout` / `<Callout>`)

Use callouts sparingly. A page covered in warning and tip boxes means the body structure is weak. Reserve callouts for:

- **Destructive actions or breaking changes** (`::: callout warning` / `::: callout danger`).
- **Non-obvious constraints** the reader will not infer (`::: callout info`).
- **Workflow shortcuts** that save significant effort (`::: callout tip`).

Always close callouts and nested containers with explicit closers (`::: /callout`, `::: /tabs`, `::: /steps`, `::: /tile`, `::: /param`) so nested structures never close early.

### Inline Tooltips (`::: tip`)

Use inline hover tooltips (`::: tip "Definition" term:"Term" ::: /tip`) at most once per page on the first occurrence of an unfamiliar domain acronym (such as `OKF` or `BM25`). Never hide required warnings or steps inside a tooltip.

## Release Notes Structure

Format release notes cleanly without deep nesting:
- Single-line version heading with a normal hyphen: `## 0.11.1 - Short Summary` (never an em-dash).
- Flat `###` category headings (`### Highlights`, `### Fixes`, `### Security`, `### Breaking Changes`) with tight single-sentence bullets.

## Anchors, Unicode Slugs & Translation Parity

Headings become anchor links automatically (`#configure-navigation`), with full Unicode letter and combining-mark support across all 13 UI locales (`en`, `es`, `fr`, `de`, `ja`, `zh`, `zh-TW`, `hi`, `ko`, `ru`, `tr`, `ar`, `pt-BR`). Write descriptive heading text so deep links remain meaningful out of context, and preserve matching heading structure across translated locales.

## Cross-Page Structure

Pages in the same section must share a predictable shape:

- Same H2 skeleton across parallel pages (every plugin reference opens the same way).
- Consistent callout placement at the exact step where risk occurs.
- Consistent heading vocabulary (use `Install`, not `Installation` / `Setup` / `Getting started` interchangeably).

The `docmd` docs site follows this skill directly; the live reference output is published at <https://docs.docmd.io>.
