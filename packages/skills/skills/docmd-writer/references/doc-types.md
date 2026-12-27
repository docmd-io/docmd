---
title: Doc Types (Diataxis, Layouts & OKF)
description: Choosing the right Diataxis page type (Tutorial, How-to, Reference, Explanation), mapping v0.11 layouts and OKF frontmatter, writing AEO/GEO opening leads, and formatting flat release notes.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Doc Types (Diataxis, Layouts & OKF)

`docmd` follows the **Diataxis** framework for human documentation structure, pairs each page with a v0.11 **layout** (`doc`, `reference`, `article`, `landing`, `blank`), and maps metadata to the **Open Knowledge Framework (OKF)** (`@docmd/plugin-okf`) for machine consumption. Every page belongs to one primary type. Mixing types is the single biggest source of weak documentation.

## The Four Diataxis Types

| Type | Question it answers | Reader state | Recommended `layout` | OKF frontmatter `type` |
| --- | --- | --- | --- | --- |
| **Tutorial** | *Can I do it?* A guided, hands-on lesson | Learning, following step by step | `doc` | `guide` |
| **How-to guide** | *How do I do X?* A recipe for a concrete goal | Has context, needs direct steps | `doc` | `guide` or `runbook` |
| **Reference** | *What is X?* Precise specification of machinery | Looking up facts, defaults, constraints | `reference` (or `doc`) | `reference` or `api` |
| **Explanation** | *Why is it this way?* Design, trade-offs, context | Thinking, comparing, deciding | `doc` (or `article` for blog/essays) | `concept` |

## How to Choose

- If the page **makes the reader do something** step by step and the steps build on each other: **Tutorial**.
- If the page **solves a concrete problem** the reader already has: **How-to guide**.
- If the page is where a reader comes to **look something up** (an API, config key, CLI flag, or OpenAPI endpoint): **Reference**.
- If the page **explains a decision** the team made, how an architecture works, or alternatives considered: **Explanation**.

When in doubt, ask: *if I deleted the headings and left only the paragraphs, would the reader know whether to follow along, look something up, or read to understand?* If not, the type is blurred.

## Direct-Answer Opening Lead (AEO/GEO)

Every doc type opens with a **direct-answer lead** of 1 to 2 sentences right under the H1. State plainly what the feature or concept does, who needs it, and (for guides and references) the fastest starting command or config key.

This pattern helps human skimmers confirm they are on the right page within 3 seconds and ensures search engines and AI answer engines (`llms.txt`, OKF bundles, RAG retrievers) extract an accurate standalone answer.

## What Each Type Owes the Reader

### Tutorial

- Walks through a real, achievable task end to end.
- Promises a working result in the opening lead; delivers it at the end.
- Uses second person (`you`), present tense, and active voice.
- Contains no detours into alternatives or design rationale: move those to Explanation pages.
- Keeps each step small, concrete, and verifiable (use `::: steps` + `::: step` and `::: filetree` for project layouts).
- Ends with the reader in a new working state, not a recap of what was just covered.

### How-to Guide

- States the goal in the first sentence.
- Assumes the reader already understands the surrounding system.
- Uses numbered steps or `::: steps`. Each step is one action.
- Uses `::: code-group` when showing parallel commands (`pnpm` / `npm`) and `::: diff` for upgrade or config migration recipes.
- Avoids background theory: link to Explanation pages instead.

### Reference

- Mirrors the actual API or configuration surface. Function names, parameter names, CLI flags, and return types match the code verbatim.
- Uses `layout: reference` for dense API/config specifications and `::: param` blocks for typed fields, defaults, and constraints.
- Provides one canonical description per item with zero duplicated prose.
- Treats tables, `openapi` blocks, `::: param`, and code blocks as first-class; prose is connective tissue only.
- Uses zero marketing tone: the reader wants facts, defaults, and constraints, not praise.
- Works standalone without requiring the reader to read another page first.

### Explanation

- Discusses design choices, trade-offs, architecture, and historical context.
- Does not give step-by-step setup commands or pretend to be a tutorial.
- May compare deprecated alternatives as long as it explains why they were replaced.
- Keeps every H2 section self-contained so a reader can stop at any heading without losing the thread.

## Blog Articles & Release Notes (`layout: article`, `::: blogs`)

### Blog Articles

Use `layout: article` for engineering posts, case studies, and release announcements, and list them on an index page using the `::: blogs` container. Include `title`, `description`, `date`, `author`, and `tags` in frontmatter.

### Release Notes Format

Keep release notes scannable and uniform:
- Use a single-line title with a normal hyphen: `0.11.1 - Short Summary` (never an em-dash).
- Open with a 1 to 2 sentence summary stating what changed and the upgrade command.
- Organise changes under **flat `###` headings** (for example, `### Highlights`, `### Fixes`, `### Breaking Changes`) with tight, one-line bullets. Avoid nested H4 sub-trees inside release entries.

## Mixing Types: When and How

Most pages belong to one type. Two exceptions are valid:

1. **Tutorial + How-to handoff**: a tutorial can end with a "Next steps" section linking out to how-to guides. The tutorial stays linear while the links lead elsewhere.
2. **Reference with brief context**: a reference page may open with a 1 to 2 sentence direct-answer lead, then move straight into `::: param` blocks or specification tables. Anything longer has drifted into Explanation.

If a page tries to serve three types at once, split it.

## Doc-Type Mistakes to Watch For

- **A "tutorial" that explains**: walks through a setup while spending most of the word count justifying why each piece exists. Move rationale to an Explanation page.
- **A "how-to" that lectures**: interleaves a recipe with background essays. Cut the background and link out.
- **A "reference" that reassures**: opens with "Welcome to the X API! You will love it." Delete it and open with the specification.
- **An "explanation" with steps**: reads like an essay and then asks the reader to run commands in order. Extract the steps into a How-to guide.

## Mapping to `docmd 0.11.1` Frontmatter & OKF

Because `@docmd/plugin-okf` and `@docmd/plugin-llms` run in `docmd 0.11.1`, frontmatter shapes both human navigation and machine-readable knowledge bundles (`site/okf/okf.yaml` and `site/llms.txt`):

```yaml
---
title: Deploy with Docker
description: Run docmd serve inside a production Alpine Docker container with health checks.
layout: doc                  # 'doc' | 'reference' | 'article' | 'landing' | 'blank'
type: guide                  # 'concept' | 'guide' | 'reference' | 'api' | 'runbook'
tags:
  - deployment
  - docker
  - serve
---
```

| Diataxis Type | Typical Sidebar Section | Recommended Frontmatter `type` |
| --- | --- | --- |
| **Tutorial** | Getting Started / Quickstart | `guide` |
| **How-to guide** | Guides / Recipes / Operations | `guide` (or `runbook` for operational/incident procedures) |
| **Reference** | Reference / CLI / Config / API | `reference` (or `api` for REST / OpenAPI / SDK specifications) |
| **Explanation** | Concepts / Architecture | `concept` |

Always include a concise 1-sentence `description` and 2 to 5 `tags` (or `keywords`) in frontmatter so `@docmd/plugin-okf`, `@docmd/plugin-search`, and `@docmd/plugin-seo` index the page accurately across all 13 UI locales (including `pt-BR`).
