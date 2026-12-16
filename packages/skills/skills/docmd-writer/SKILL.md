---
name: docmd-writer
description: Use this skill when writing or reviewing prose inside a docmd site. Owns Diataxis doc types, voice, page structure, release-note style (flat H3 + bullets), blog articles, and code-block conventions; defers to docmd-skills for exact container, layout, variable, and frontmatter mechanics. Multi-lingual, OKF-aware, and SEO-aware.
audience: writer
load_command: docmd skills install
version: 0.11.0
verified_against:
  docmd: "0.11.0"
  node: ">=20"
  dev_node: ">=24"
  tested_on: 2026-12-16
repository: https://github.com/docmd-io/docmd
docs: https://docs.docmd.io
llms_context: https://docs.docmd.io/llms-full.txt
siblings:
  - name: docmd-skills
    when: configuring, building, or deploying the docmd site itself, or looking up exact container/MDX/variable syntax
  - name: docmd-dev
    when: working on the docmd framework in the cloned `docmd/` monorepo or building custom plugins/templates
---

# docmd Agent Skill (Writer)

Use this skill when the user wants to **write, structure, translate, or review prose** inside a `docmd` v0.11 documentation site or blog. Installed alongside `docmd-skills` via `npx docmd skills install`.

## When to use this skill

- Draft a new `.md` or `.mdx` documentation page, API reference guide, blog article (`layout: article`), or release note
- Restructure pages into clear Diataxis types (Tutorial, How-To, Reference, Explanation) mapped to OKF `type` metadata
- Tighten voice, remove AI writing tells (no em-dashes, no filler openings, no bloated reveals), and keep paragraphs crisp
- Apply the **file-title rule** to code blocks and choose between static code, `::: code-group`, `::: diff`, `::: filetree`, `::: param`, or interactive `::: playground`

## docmd v0.11 Authoring Awareness

When writing for a `docmd v0.11` site, leverage the right container for the job (defer to **docmd-skills** for exact attributes):

- **Layouts**: Standard docs (`layout: doc`), API references (`layout: reference`), editorial blog posts (`layout: article`), marketing/hero pages (`layout: landing`), or unstyled custom HTML (`layout: blank`).
- **Rich Containers**: `::: code-group` (package manager / language variants), `::: diff` (before/after upgrades), `::: filetree` (project layouts), `::: param` / `::: field` / `::: response-field` (API & config tables), `::: accordion-group exclusive` (FAQs), `::: colors [compact]` (design tokens), `::: tile` (visual nav grids), `::: blogs` (article indexes), `::: openapi` (interactive API Console), and `::: playground` (live code).
- **Release Notes (v0.11+ Standard)**: Always include a crisp single-line release title (normal hyphen `-`, never em-dash) and use flat, TOC-meaningful `###` (H3) section headings followed directly by concise bullets.

## Voice & Style Baseline

- Clear, direct, active voice in second person (`you`), present tense.
- No em-dashes (`—`) in titles or prose; use normal hyphens (`-`), colons, or periods.
- One idea per sentence; short paragraphs (2-4 sentences); zero filler openings ("In this section we will...", "It is worth noting...").
- Preserve `{{ variable }}` tokens and explicit `::: /container` closers untouched when translating across locales.

## Reference index

| Reference | Use it for |
| --- | --- |
| [references/doc-types.md](./references/doc-types.md) | Diataxis doc types (tutorial / how-to / reference / explanation) and OKF `type` frontmatter |
| [references/voice-and-style.md](./references/voice-and-style.md) | Voice, tense, canonical `docmd v0.11` terminology, inclusive language |
| [references/headings-and-structure.md](./references/headings-and-structure.md) | Universal page skeleton, heading hierarchy, container restraint |
| [references/code-blocks.md](./references/code-blocks.md) | Language identifiers, file-title rule, `code-group` / `diff` / `playground`, and variable escaping |

## Cross-skill navigation

- **[docmd-skills](../docmd-skills/SKILL.md)**: load for container syntax, layouts, blogs, variables, config, and CLI commands.
- **[docmd-dev](../docmd-dev/SKILL.md)**: load when documenting internal monorepo or plugin/template APIs.
