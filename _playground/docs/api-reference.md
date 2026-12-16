---
title: "API Reference Layout"
description: "Staging preview of the reference layout and structured parameter blocks."
layout: reference
---

# Publish Build Endpoint

`POST /v1/sites/{siteId}/builds`

Trigger a static site build and publish artifacts to the edge CDN.

## Parameters

::: param siteId type="string" required
Unique identifier of the target documentation project.
::: /param

::: param branch type="string" default="main"
Git branch, tag, or commit SHA to build from.
::: /param

::: param engine type="'js' | 'rust' | 'python'" default="js"
Markdown compiler engine selected for this build run.
::: /param

## Example Request

```bash
curl -X POST https://api.docmd.io/v1/sites/site_01/builds \
  -H "Authorization: Bearer $DOCMD_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"branch": "main", "engine": "rust"}'
```

## Example Response

```json
{
  "id": "bld_01JXYZ",
  "status": "queued",
  "pages": 42,
  "durationMs": 545
}
```
