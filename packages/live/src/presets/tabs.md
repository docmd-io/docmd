## Synced Code Groups & Tabs

Clicking a tab in one `::: code-group` automatically syncs every matching group on the page without shifting your scroll position.

::: code-group
```bash [pnpm]
pnpm add -D @docmd/core
pnpm docmd dev
```
```bash [npm]
npm install -D @docmd/core
npx docmd dev
```
```bash [bun]
bun add -d @docmd/core
bunx docmd dev
```
:::

### Build & Deploy Commands (Auto-Synced)

::: code-group
```bash [pnpm]
pnpm docmd build --strict
pnpm docmd deploy --cloudflare
```
```bash [npm]
npx docmd build --strict
npx docmd deploy --cloudflare
```
```bash [bun]
bunx docmd build --strict
bunx docmd deploy --cloudflare
```
:::

### Rich Content Tabs

::: tabs
::: tab "TypeScript Config" icon:code-2
```ts
import { defineConfig } from '@docmd/core';

export default defineConfig({
  title: 'My Docs',
  template: 'default',
  theme: { palette: 'indigo', appearance: 'system' },
});
```
::: /tab

::: tab "JSON Config" icon:file-json
```json
{
  "title": "My Docs",
  "template": "default",
  "theme": { "palette": "indigo", "appearance": "system" }
}
```
::: /tab
::: /tabs
