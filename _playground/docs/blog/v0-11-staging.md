---
title: "Inside docmd v0.11 Staging Architecture"
description: "How _playground and docmd-io/staging validate every package tarball before release."
layout: blog
date: "2026-12-16"
author: "docmd Team"
tags: ["release", "architecture", "v0.11"]
---

# Inside docmd v0.11 Staging Architecture

Every staging deployment packs all 37 `@docmd/*` monorepo packages into standalone tarballs, installs them into a clean consumer project with `npm install`, and builds this site end-to-end.

## What Gets Verified Automatically

1. **Lean `@docmd/api` & `@docmd/runtime` split**: Ensures plugins only pull public contracts while core orchestrates runtime hooks cleanly.
2. **Per-platform Rust packages**: Validates `optionalDependencies` filtering across operating systems with zero `postinstall` scripts.
3. **Default UI v2 & Switcher Tags**: Confirms unified `tag` pills across navigation, versions, projects, and locales.
4. **Built-in `@docmd/skills` & Deep Doctor**: Tests workspace-aware diagnostics and `lite-audit` security checks.
