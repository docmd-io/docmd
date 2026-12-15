## Diff Viewer & File Tree

Toggle between **Unified** and **Split** diff modes live in the preview.

::: diff title:"docmd.config.ts"
```ts
export default {
  siteTitle: 'Legacy Docs',
  theme: {
    name: 'sky',
    defaultMode: 'light',
  },
};
```
```ts
import { defineConfig } from '@docmd/core';

export default defineConfig({
  title: 'Modern Docs',
  template: 'default',
  theme: {
    palette: 'indigo',
    appearance: 'system',
  },
});
```
:::

### Workspace Directory Tree

::: filetree
- my-docs/
  - **docmd.config.ts** # Typed site configuration
  - docs/
    - index.md # Landing page
    - getting-started/
      - **quickstart.md** # Highlighted entry
      - installation.md
    - blog/
      - index.md # Renders ::: blogs grid
      - launch-post.md
  - assets/
    - logo.svg
:::
