/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/deployer
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import type { DeployContext } from '../context.js';

export function generateFloo(ctx: DeployContext): string {
  // Floo serves the built output directory as a production web app.
  // Like the Netlify provider, do NOT emit a catch-all rewrite to
  // /index.html for non-SPA sites: docmd generates real HTML files
  // for every route, and a catch-all would turn missing routes into
  // soft-404s. SPA mode is the exception, where client-side routing
  // needs every path to fall back to the generated index.html.
  const rewrites = ctx.isSpa
    ? `,
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]`
    : '';

  return `{
  "name": "${ctx.title}",
  "buildCommand": "docmd build",
  "outputDirectory": "${ctx.outDir}",
  "installCommand": "npm install && npm install -g @docmd/core@${ctx.version}",
  "framework": null,
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options",  "value": "nosniff" },
        { "key": "X-Frame-Options",          "value": "SAMEORIGIN" },
        { "key": "X-XSS-Protection",         "value": "1; mode=block" },
        { "key": "Referrer-Policy",          "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy",       "value": "camera=(), microphone=(), geolocation=()" },
        { "key": "Content-Security-Policy",  "value": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'self'" }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=15552000, immutable" }
      ]
    },
    {
      "source": "/(.*).html",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }
      ]
    }
  ]${rewrites}
}
`;
}
