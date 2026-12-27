---
title: Validation, Diagnostics & Troubleshooting
description: Reference for docmd validate, docmd doctor (workspace diagnostics and lite-audit@0.1.3), strict mode, link checker rules (external:, query strings, percent-encoding, unfenced scanning, Unicode anchors), and troubleshooting in docmd 0.11.1.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Validation, Diagnostics & Troubleshooting

## 1. Content & Link Validation (`docmd validate`)

`docmd validate` scans your Markdown/MDX files for broken internal links, missing images, and missing container source files (`::: playground src="..."`, `::: embed src="..."`) without running a full build.

```bash
# Interactive validation report
npx @docmd/core validate

# Fail with exit code 1 on any error (recommended in CI)
npx @docmd/core validate --strict

# Machine-readable JSON output for CI pipelines or AI agents (still exits 1 on errors)
npx @docmd/core validate --json
```

### Link & Container Checker Rules (`v0.11.1`)

The built-in validator matches the build pipeline's link resolver closely:

1. **Fenced Code & Container Example Exclusion (`forEachUnfencedLine`):** Both link validation (`validateLinks`) and container source validation (`validateContainerSources`) iterate with `forEachUnfencedLine`, skipping lines inside triple-or-longer backtick (```` ``` ````) and tilde (`~~~`) code fences. Documenting example syntax such as `::: playground src="./demo.js" /:::` inside fenced blocks never triggers false-positive errors.
2. **`external:` & `raw:` Link Prefixes:** `docmd` prefixes (`external:https://...`, `raw:...`) are stripped cleanly before scheme detection so explicitly marked external links never fail as broken relative paths.
3. **Query Strings & Fragments (`?query`, `#hash`):** Query parameters and heading anchors are stripped before filesystem resolution, while schemes like `https:`, `mailto:`, and `//host` are accepted (unsafe `javascript:`, `vbscript:`, and `file:` links are still flagged).
4. **Percent-Encoded Links:** Paths containing percent-encoded characters (such as `%20` for spaces or encoded Unicode segments) are decoded safely via `decodeURIComponent` before checking disk targets.
5. **Unicode Page Addresses & Combining-Mark Heading Anchors (`#331`-`#336`):** Full Unicode page paths, non-ASCII filenames, and heading anchors containing Unicode combining marks resolve consistently across Markdown parsing, TOC generation, and link validation.
6. **Markdown Link Titles & Trailing Slashes:** Quoted titles (`[Guide](./guide.md "Read guide")`), angle-bracket targets (`[Guide](<./my guide.md>)`), empty alt-text images (`![](./diagram.svg)`), and trailing slashes (`/guide/` -> `guide.md` or `guide/index.md`) all validate accurately.
7. **Root `/assets/` & Exclusions:** `/assets/...` resolves against project-root `assets/`, and files matching `config.exclude`, `.gitignore`, or `.docmdignore` are skipped consistently with the build.

---

## 2. Environment, Workspace & Security Diagnostics (`docmd doctor`)

`docmd doctor` inspects your runtime environment, configuration, navigation targets, plugins, multi-project workspace health, and static security posture:

```bash
# Run all core, workspace, plugin, and lite-audit checks
npx @docmd/core doctor

# Automatically install missing official plugins or templates
npx @docmd/core doctor --fix

# Output structured JSON diagnostics (includes workspace and securityAudit reports)
npx @docmd/core doctor --json
```

### What `docmd doctor` Checks

| Category | Check | Resolution |
| :--- | :--- | :--- |
| **Runtime** | Node.js `>= 20.0.0`, OS/arch, lockfile package manager | Upgrade Node.js to v20 LTS or v22 LTS. |
| **Config & Routes** | `docmd.config.*` syntax, logo/favicon/banner paths, and `navigation` targets | Fix broken routes or run `docmd migrate --upgrade --dry-run` for legacy keys. |
| **Workspace** | Scans every project declared under `workspace.projects` when run at a workspace root | Review per-project document counts, warnings, and errors in the summary. |
| **Security Audit (`lite-audit@0.1.3`)** | Static security & hygiene scan across docs and config (unsafe HTML/script patterns, leaked secrets, risky directives) | Apply the rule-specific `fix` recommendation reported per file and line. |
| **Dependencies** | Missing optional plugins (`math`, `pwa`, `threads`, `iconify`), templates, engines, or `docmd-search` peers | Run `docmd doctor --fix` or `docmd build` (triggers batch pre-flight auto-install). |
| **Plugins** | Per-plugin `onDoctorCheck` hooks (OpenAPI spec paths, AI config, Git shallow clone check, Threads storage) | Follow the hint returned by the plugin check. |

---

## 3. Strict Mode & Clean Rebuilds (`--strict`, `--no-cache`)

Both `docmd build` and `docmd validate` accept `--strict` (or `DOCMD_STRICT=true`):

```bash
npx @docmd/core build --strict
DOCMD_STRICT=true npx @docmd/core validate
```

When debugging stale build outputs or after upgrading plugins/templates, bypass the `.docmd/cache/build` incremental cache:

```bash
npx @docmd/core build --no-cache --strict
```

---

## 4. Common Troubleshooting Scenarios

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| Nested `::: callout` or `::: tabs` closes early | Generic `:::` closer matched the inner container | Use explicit typed closers (`::: /callout`, `::: /tabs`, `::: /tab`, `::: /steps`, `::: /step`). |
| Inline `::: icon` consumes the rest of the paragraph | Missing self-closing `/:::` delimiter | Close inline/leaf directives with `/:::` (for example `::: icon zap color:warning /:::`). |
| `{{ env.MY_VAR }}` renders empty | `env.*` is opt-in by default to prevent secret leaks | Add `"MY_VAR"` to `security.allowEnv` in `docmd.config.json`, or use `DOCMD_VAR_MY_VAR`. |
| `{{ variable }}` renders literally or strips content | Undefined variable without fallback, or literal braces not escaped | Define the variable, add a fallback `{{ var \|\| "default" }}`, or escape with `\{{ var }}`. |
| `robots.txt` or `CNAME` ends up under `/assets/` | File was placed in `assets/` instead of `public/` | Move root-level static files into the top-level `public/` directory. |
| `@docmd/plugin-threads` cannot save comments under `docmd serve` | `docmd serve` is read-only by default | Set `serve.actions.enabled: true` with explicit `origins` and `identityHeader` in `docmd.config.json`. |
| Stale pages after changing templates or shared config | Incremental build cache hit in `.docmd/cache/build` | Re-run with `npx @docmd/core build --no-cache`. |
| Workspace project appears unexpectedly in switcher | Showcase project lacks `hidden: true` | Add `"hidden": true` to that project entry under `workspace.projects`. |
