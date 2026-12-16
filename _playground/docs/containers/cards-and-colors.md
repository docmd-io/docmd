---
title: "Cards, Tiles & Colors"
description: "Visual staging test for cards, preview tiles, color swatches, status tags, and steps."
---

# Cards, Tiles & Colors

## Color Swatches

::: colors
::: color "Indigo Accent" #4f46e5 :::
::: color "Emerald" #10b981 :::
::: color "Amber" #f59e0b :::
::: color "Rose" #f43f5e :::
::: /colors

## Inline Status Tags

::: tag Stable color="success" :::
::: tag Beta color="purple" :::
::: tag Deprecated color="warning" :::
::: tag Breaking color="danger" :::

## Steps & Accordions

::: steps
1. **Install dependencies**

   Install `@docmd/core` from npm (native platform Rust binaries are resolved automatically via `optionalDependencies`).

2. **Load AI Agent Skills**

   Run `docmd skills install` to configure `docmd-skills`, `docmd-writer`, and `docmd-dev` for your editor.

3. **Verify & Deploy**

   Run `docmd doctor` for deep workspace and `lite-audit` security checks before building.
::: /steps

::: accordion "How do switcher tags work?"
Versions, workspace projects, i18n locales, and navigation items all share the same `tag` property (`"beta"`, `"stable"`, `"NEW"`, or `{ "text": "LTS", "color": "green" }`).
::: /accordion
