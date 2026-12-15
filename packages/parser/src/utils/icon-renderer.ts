/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import * as lucideStatic from 'lucide-static';

// Convert kebab-case to PascalCase (e.g., arrow-right -> ArrowRight)
function kebabToPascal(str: string): string {
  return str.split('-').map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
}

const exceptions: any = {
  'arrow-up-right-square': 'ExternalLink',
  'file-cog': 'Settings',
  'cloud-upload': 'UploadCloud'
};

// Built-in Lucide-compatible stroke SVGs for brand icons removed in lucide-static v1.x
const BRAND_ICON_FALLBACKS: Record<string, string> = {
  github: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>',
  gitlab: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="m22 13.29-3.33-10a.42.42 0 0 0-.14-.18.38.38 0 0 0-.22-.11.39.39 0 0 0-.23.07.42.42 0 0 0-.14.18l-2.26 6.67H8.32L6.1 3.26a.42.42 0 0 0-.1-.18.38.38 0 0 0-.26-.08.39.39 0 0 0-.23.07.42.42 0 0 0-.14.18L2 13.29a.74.74 0 0 0 .27.83L12 21l9.69-6.88a.71.71 0 0 0 .31-.83Z"/></svg>',
  twitter: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"/></svg>',
  x: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4l11.733 16h4.267l-11.733-16z"/><path d="M4 20l6.768-6.768m2.46-2.46L20 4"/></svg>',
  youtube: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/></svg>',
  linkedin: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>',
  figma: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 5.5A3.5 3.5 0 0 1 8.5 2H12v7H8.5A3.5 3.5 0 0 1 5 5.5z"/><path d="M12 2h3.5a3.5 3.5 0 1 1 0 7H12V2z"/><path d="M12 12.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0z"/><path d="M5 19.5A3.5 3.5 0 0 1 8.5 16H12v3.5a3.5 3.5 0 1 1-7 0z"/><path d="M5 12.5A3.5 3.5 0 0 1 8.5 9H12v7H8.5A3.5 3.5 0 0 1 5 12.5z"/></svg>',
  slack: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="3" height="8" x="13" y="2" rx="1.5"/><path d="M19 8.5V10h1.5A1.5 1.5 0 1 0 19 8.5"/><rect width="3" height="8" x="8" y="14" rx="1.5"/><path d="M5 15.5V14H3.5A1.5 1.5 0 1 0 5 15.5"/><rect width="8" height="3" x="14" y="13" rx="1.5"/><path d="M15.5 19H14v1.5a1.5 1.5 0 1 0 1.5-1.5"/><rect width="8" height="3" x="2" y="8" rx="1.5"/><path d="M8.5 5H10V3.5A1.5 1.5 0 1 0 8.5 5"/></svg>'
};

function escapeHtml(str: any): string {
  const s = typeof str === 'string' ? str : String(str || '');
  return s.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[m] as string);
}

export type IconResolver = (name: string, options: any) => string | null;

const customResolvers: IconResolver[] = [];

export function registerIconResolver(resolver: IconResolver): void {
  customResolvers.push(resolver);
  if (typeof globalThis !== 'undefined') {
    (globalThis as any).__DOCMD_ICON_RESOLVERS__ = (globalThis as any).__DOCMD_ICON_RESOLVERS__ || [];
    if (!(globalThis as any).__DOCMD_ICON_RESOLVERS__.includes(resolver)) {
      (globalThis as any).__DOCMD_ICON_RESOLVERS__.push(resolver);
    }
  }
}

export function clearIconResolvers(): void {
  customResolvers.length = 0;
  if (typeof globalThis !== 'undefined') {
    (globalThis as any).__DOCMD_ICON_RESOLVERS__ = [];
  }
}

function renderIcon(name: string, options: any = {}) {
  if (!name) return '';

  // 1. Local custom resolvers (e.g., @docmd/plugin-iconify)
  for (const resolver of customResolvers) {
    try {
      const res = resolver(name, options);
      if (res) return res;
    } catch { /* ignore */ }
  }

  // 2. Global resolvers (cross-bundle / worker pool)
  const globals = typeof globalThis !== 'undefined' ? (globalThis as any).__DOCMD_ICON_RESOLVERS__ : null;
  if (Array.isArray(globals)) {
    for (const resolver of globals) {
      if (typeof resolver === 'function') {
        try {
          const res = resolver(name, options);
          if (res) return res;
        } catch { /* ignore */ }
      }
    }
  }

  // 3. Built-in Lucide icons + brand icon fallbacks (default zero-dependency)
  const key = exceptions[name] || kebabToPascal(name);
  const svgData = (lucideStatic as any)[key] || BRAND_ICON_FALLBACKS[name.toLowerCase()];

  if (!svgData) return ''; // Fail silently or warn via callback

  const escape = escapeHtml;

  // Inject attributes into the raw SVG string
  const attrs = [
    `class="lucide-icon icon-${escape(name)} ${escape(options.class || '')}"`,
    `width="${escape(options.width || '1em')}"`,
    `height="${escape(options.height || '1em')}"`,
    `stroke="${escape(options.stroke || 'currentColor')}"`,
    `stroke-width="${escape(options.strokeWidth || 2)}"`,
    'fill="none"',
    'stroke-linecap="round"',
    'stroke-linejoin="round"'
  ].join(' ');

  return svgData.replace('<svg', `<svg ${attrs}`);
}

export { renderIcon };