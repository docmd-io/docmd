---
title: "Code Groups, Diffs & File Trees"
description: "Visual staging test for synced code groups, unified/split diffs, and file trees."
---

# Code Groups, Diffs & File Trees

## Synced Code Groups

::: code-group
```bash [pnpm]
pnpm add -D @docmd/core@beta
pnpm docmd dev
```

```bash [npm]
npm install -D @docmd/core@beta
npx docmd dev
```

```bash [bun]
bun add -d @docmd/core@beta
bunx docmd dev
```
::: /code-group

## Code Diff

::: diff
```json [Before (v0.10)]
{
  "theme": {
    "name": "sky",
    "defaultMode": "light"
  }
}
```

```json [After (v0.11)]
{
  "template": "default",
  "palette": "sky",
  "appearance": {
    "defaultMode": "system"
  }
}
```
::: /diff

## Project File Tree

::: filetree
- docmd.config.json *highlighted*
- docs/
  - index.md
  - api-reference.md
  - blog/
    - index.md
    - v0-11-staging.md
- public/
  - favicon.ico
::: /filetree
