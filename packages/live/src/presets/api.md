## Structured API & Config Parameters

Document REST endpoints, SDK options, and CLI flags with typed `::: param`, `::: field`, and `::: response-field` blocks.

::: param "projectId" type:string location:path required
Unique workspace identifier (e.g. `proj_01J9X`). Required on all cloud endpoints.
::: /param

::: param "palette" type:string location:body default:"default"
Active theme palette name (`default`, `indigo`, `emerald`, `amber`, `rose`, `violet`, `slate`) or custom token map.
::: /param

::: param "incremental" type:boolean location:query default:true
Reuse `.docmd/cache/build` SHA-256 page manifests to skip unchanged Markdown renders.
::: /param

::: param "siteTitle" type:string deprecated
Legacy v0.9 alias. Use top-level `title` instead.
::: /param

### Response Fields

::: response-field "pages" type:number required
Total HTML pages emitted during this build pass.
::: /response-field

::: response-field "durationMs" type:number required
End-to-end compilation duration in milliseconds.
::: /response-field
