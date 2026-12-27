---
title: Deployment & Hosting
description: Guide to deploying docmd 0.11.1 sites using docmd deploy (Cloudflare, Vercel, Netlify, Docker, GitHub Pages, nginx, Caddy), docmd serve, the public/ static root asset pipeline, and redirects.
verified_against:
  docmd: "0.11.1"
  tested_on: "2026-12-27"
---

# Deployment & Hosting

## 1. Automated Deployment Manifests (`docmd deploy`)

Generate production-ready hosting manifests in one command (add `--force` to overwrite existing files):

```bash
npx @docmd/core deploy --cloudflare     # wrangler.jsonc, _headers, _redirects
npx @docmd/core deploy --vercel         # vercel.json
npx @docmd/core deploy --netlify        # netlify.toml
npx @docmd/core deploy --github-pages   # .github/workflows/deploy.yml
npx @docmd/core deploy --docker         # Dockerfile, .dockerignore
npx @docmd/core deploy --nginx          # nginx.conf
npx @docmd/core deploy --caddy          # Caddyfile
```

`docmd deploy` generates configuration files locally without pushing to cloud providers, so you can review and commit them cleanly.

---

## 2. Public Static Root Assets (`public/` & `config.static`) & Redirects

`docmd` automatically copies every file inside your project's top-level **`public/`** directory verbatim to the root of your output directory (`site/`). Use `public/` for root-level crawler, routing, and verification files that must live at `/<filename>` rather than `/assets/<filename>`:

```text
my-docs/
├── public/
│   ├── robots.txt                 -> site/robots.txt
│   ├── CNAME                      -> site/CNAME
│   ├── favicon.ico                -> site/favicon.ico
│   ├── _redirects                 -> site/_redirects
│   └── .well-known/
│       └── security.txt           -> site/.well-known/security.txt
├── assets/                        -> site/assets/
├── docs/
└── docmd.config.json
```

- **Custom Directory:** Override via `"static": "static-root"` (or an array of directories) in `docmd.config.json`, or disable with `"static": false`.
- **Static Page Redirects:** Map legacy routes in `docmd.config.json` under `"redirects": { "/old-path": "/new-path/" }` to emit static meta-refresh HTML redirect pages that work on every static host.

---

## 3. Production HTTP Server (`docmd serve`)

`docmd serve` provides a hardened zero-config production HTTP server suited to Docker containers, Kubernetes pods, and private internal documentation servers:

```bash
npx @docmd/core serve
npx @docmd/core serve --host 0.0.0.0 --port 4173
```

### `docmd dev` vs `docmd serve`

| Capability | `docmd dev` | `docmd serve` |
| :--- | :--- | :--- |
| File watchers & WebSocket HMR | Enabled | **Disabled** (zero watcher overhead) |
| Gzip / Deflate compression | Disabled | **Enabled** |
| Security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`) | Relaxed for HMR | **Hardened** |
| Health check probe | - | **`GET /healthz`** (`503` while building, `200 OK` JSON once ready) |
| Plugin server actions (`/__docmd/action`) | Always enabled (`ctx.mode === 'dev'`) | **Opt-in** via `serve.actions.enabled: true` (`ctx.mode === 'serve'`) |
| MCP over HTTP (`POST /mcp`) | - | **Opt-in** via `serve.mcp.enabled: true` |

### Host & Port Resolution Precedence

1. CLI flags (`--host`, `--port` / `-p`)
2. Environment variables (`DOCMD_HOST`, `PORT`)
3. `docmd.config.json` (`serve.host`, `serve.port`)
4. Defaults (`127.0.0.1:3000`)

Unlike `dev`, `docmd serve` exits with code `1` if the requested port is already bound.

### Enabling Live Server Actions (`@docmd/plugin-threads`, etc.) in Production

By default, `docmd serve` is strictly read-only. To allow live plugins such as `@docmd/plugin-threads` to persist changes behind an authenticating reverse proxy (Cloudflare Access, Pomerium, oauth2-proxy):

```jsonc "docmd.config.json"
{
  "serve": {
    "host": "0.0.0.0",
    "port": 4173,
    "actions": {
      "enabled": true,
      "origins": ["https://docs.internal.example.com"], // Strict Origin allow-list
      "identityHeader": "x-forwarded-email"             // Populated by trusted auth proxy
    }
  }
}
```

When `identityHeader` is set, `docmd serve` rejects write actions missing that header with `401 Unauthenticated` and passes the verified identity to plugins as `ctx.caller.identity`.

### Enabling Stateless MCP over HTTP (`POST /mcp`)

Expose your documentation tools and `docmd://skills/*` resources to remote AI assistants:

```jsonc "docmd.config.json"
{
  "serve": {
    "mcp": {
      "enabled": true,
      "origins": ["https://docs.internal.example.com"]
    }
  }
}
```

Connect from Claude Code:

```bash
claude mcp add --transport http my-docs https://docs.internal.example.com/mcp
```

---

## 4. Docker & Kubernetes Deployment

Run `npx @docmd/core deploy --docker` or use a multi-stage Dockerfile:

```dockerfile
# Stage 1: Build static site and indexes
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx @docmd/core build --strict

# Stage 2: Production server
FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/docmd.config.json ./
COPY --from=builder /app/site ./site
COPY --from=builder /app/docs ./docs

EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:4173/healthz || exit 1

CMD ["npx", "@docmd/core", "serve", "--host", "0.0.0.0", "--port", "4173"]
```

---

## 5. GitHub Actions & GitHub Pages

```yaml
name: Deploy Documentation
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # Full git history for @docmd/plugin-git
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx @docmd/core doctor
      - run: npx @docmd/core validate --strict
      - run: npx @docmd/core build --strict
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./site
      - uses: actions/deploy-pages@v4
```

### Subpath Hosting (`base`)

When deploying to a repository subpath (`https://<org>.github.io/<repo>/`), set `url` and `base` in `docmd.config.json`:

```json "docmd.config.json"
{
  "url": "https://org.github.io/repo-name",
  "base": "/repo-name/"
}
```

---

## 6. Static Hosting Providers (Cloudflare, Vercel, Netlify, nginx, Caddy)

| Provider | CLI Generator | Build Command | Output Directory | Node Version |
| :--- | :--- | :--- | :--- | :--- |
| **Cloudflare Pages / Workers** | `docmd deploy --cloudflare` | `npx @docmd/core build` | `site` | `20` or `22` |
| **Vercel** | `docmd deploy --vercel` | `npx @docmd/core build` | `site` | `20.x` or `22.x` |
| **Netlify** | `docmd deploy --netlify` | `npx @docmd/core build` | `site` | `20` or `22` |

### nginx Configuration

```nginx
server {
    listen 80;
    server_name docs.example.com;
    root /var/www/docmd/site;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;

    location / {
        try_files $uri $uri/ $uri.html =404;
    }

    error_page 404 /404.html;
}
```

### Caddy Configuration (`Caddyfile`)

```caddyfile
docs.example.com {
    root * /var/www/docmd/site
    encode zstd gzip
    try_files {path} {path}/ {path}.html
    file_server
    handle_errors {
        @404 expression {http.error.status_code} == 404
        rewrite @404 /404.html
        file_server
    }
}
```
