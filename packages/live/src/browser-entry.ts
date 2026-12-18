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

import { createMarkdownProcessor, processContent } from '@docmd/parser/dist/markdown-processor.js';
import { markdownSetup as mathMarkdownSetup } from '@docmd/plugin-math';
import { markdownSetup as mermaidMarkdownSetup } from '@docmd/plugin-mermaid';
import { markdownSetup as playgroundMarkdownSetup } from '@docmd/plugin-playground';

declare const __DOCMD_VERSION__: string;
const LIVE_VERSION = typeof __DOCMD_VERSION__ !== 'undefined' ? __DOCMD_VERSION__ : 'dev';

if (typeof window !== 'undefined') {
    (window as any).docmd = (window as any).docmd || {};
    (window as any).docmd.version = LIVE_VERSION;
}

const VALID_PALETTES = new Set(['default', 'indigo', 'emerald', 'amber', 'rose', 'violet', 'slate']);

function escapeAttr(str: string): string {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Expose the compile function to the window.docmd global
async function compile(markdown: string, config: any = {}) {
    const rawPalette = typeof config?.theme?.palette === 'string' ? config.theme.palette : 'default';
    const palette = VALID_PALETTES.has(rawPalette) ? rawPalette : 'default';
    const appearance = config?.theme?.appearance === 'dark' ? 'dark' : 'light';

    const defaults: any = {
        siteTitle: 'Live Preview',
        template: 'default',
        theme: { appearance, name: 'default', palette, codeHighlight: true },
        layout: { spa: false },
        copyCode: true,
        ...config
    };

    // 1. Process Markdown with Plugin Support
    const md = createMarkdownProcessor(defaults, (parser) => {
        // Math (KaTeX)
        mathMarkdownSetup(parser);

        // Mermaid (container ::: mermaid and fence ```mermaid)
        mermaidMarkdownSetup(parser);

        // Playground (container ::: playground and fence ```* playground)
        playgroundMarkdownSetup(parser);
    });
    const result = processContent(markdown, md, defaults);

    if (!result) return '<p>Error parsing markdown</p>';

    // Dynamic assets root based on route depth (works on root domain and subpaths)
    const hasSubpath = typeof window !== 'undefined' && window.location.pathname.split('/').some(Boolean);
    const assetsRoot = hasSubpath ? '../assets' : './assets';

    // Theme & palette init script for live preview (FOUC-free)
    const themeInitScript = `
    (function () {
      try {
        var theme = "${appearance}";
        var palette = "${palette}";
        document.documentElement.setAttribute('data-theme', theme);
        if (palette && palette !== 'default') {
          document.documentElement.setAttribute('data-palette', palette);
        } else {
          document.documentElement.removeAttribute('data-palette');
        }
        var lightLink = document.getElementById('hljs-light');
        var darkLink = document.getElementById('hljs-dark');
        if (lightLink && darkLink) {
          lightLink.disabled = theme === 'dark';
          darkLink.disabled = theme === 'light';
        }
      } catch (e) {}
    })();
    `;

    const hasMath = result.htmlContent.includes('katex') || /\$\$|\$[^\s$]/.test(markdown);
    const katexCss = hasMath
        ? `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css">`
        : '';

    const hasMermaid = result.htmlContent.includes('mermaid');
    // Mermaid init with securityLevel: 'strict' (matches core security hardening)
    const mermaidScript = hasMermaid
        ? `
    <script type="module">
        import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
        async function renderMermaidDiagrams() {
            try {
                const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                mermaid.initialize({
                    startOnLoad: false,
                    theme: isDark ? 'dark' : 'default',
                    securityLevel: 'strict',
                });
                const nodes = document.querySelectorAll('.mermaid');
                nodes.forEach((node) => {
                    if (!node.dataset.mermaidSrc) {
                        node.dataset.mermaidSrc = node.textContent || '';
                    } else {
                        node.removeAttribute('data-processed');
                        node.textContent = node.dataset.mermaidSrc;
                    }
                });
                if (nodes.length > 0) {
                    await mermaid.run({ nodes });
                }
            } catch (e) { console.error('Mermaid error:', e); }
        }
        window.__docmdRenderMermaid = renderMermaidDiagrams;
        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            renderMermaidDiagrams();
        } else {
            document.addEventListener('DOMContentLoaded', renderMermaidDiagrams);
        }
    </script>
    `
        : '';

    // Full v0.11.0 Default Template v2 container interactivity inside the preview iframe:
    // - Synced ::: code-group & ::: tabs (scroll-compensated)
    // - ::: diff Unified / Split toggle
    // - ::: color / ::: colors click-to-copy hex swatches
    // - ::: accordion-group exclusive mode
    // - Copy buttons on fenced code blocks
    // - Live theme & palette postMessage sync
    const interactivityScript = `
    <script>
    (function () {
        function activateTab(container, index) {
            var navItems = container.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item');
            var panes = container.querySelectorAll(':scope > .docmd-tabs-content > .docmd-tab-pane');
            for (var i = 0; i < navItems.length; i++) navItems[i].classList.toggle('active', i === index);
            for (var j = 0; j < panes.length; j++) panes[j].classList.toggle('active', j === index);
        }

        // Inject crisp copy buttons on code blocks (matches Default Template v2)
        function initCopyCodeButtons() {
            var blocks = document.querySelectorAll('.docmd-prose pre');
            var copySvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>';
            var checkSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
            blocks.forEach(function (pre) {
                if (pre.closest('.docmd-diff') || pre.closest('.docmd-playground')) return;
                var parent = pre.parentElement;
                if (!parent || parent.querySelector('.copy-code-button')) return;
                var host = parent.classList.contains('docmd-code-block-wrapper') ? parent : pre;
                if (host === pre) {
                    var wrap = document.createElement('div');
                    wrap.className = 'docmd-code-block-wrapper';
                    pre.parentNode.insertBefore(wrap, pre);
                    wrap.appendChild(pre);
                    host = wrap;
                }
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'copy-code-button';
                btn.setAttribute('aria-label', 'Copy code');
                btn.title = 'Copy code';
                btn.innerHTML = copySvg;
                btn.addEventListener('click', function () {
                    var code = pre.querySelector('code');
                    var text = code ? code.textContent : pre.textContent;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(text || '').then(function () {
                            btn.innerHTML = checkSvg;
                            btn.classList.add('copied');
                            setTimeout(function () {
                                btn.innerHTML = copySvg;
                                btn.classList.remove('copied');
                            }, 1600);
                        }).catch(function () {});
                    }
                });
                host.appendChild(btn);
            });
        }

        document.addEventListener('click', function (e) {
            // 1. Tabs & Synced Code-Groups
            var tabItem = e.target.closest('.docmd-tabs-nav-item');
            if (tabItem) {
                var container = tabItem.closest('.docmd-tabs');
                if (container) {
                    var navItems = Array.prototype.slice.call(
                        container.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item')
                    );
                    var index = navItems.indexOf(tabItem);
                    if (index !== -1) {
                        activateTab(container, index);
                        var syncGroup = container.getAttribute('data-tab-sync');
                        var tabLabel = tabItem.getAttribute('data-tab-label');
                        if (syncGroup && tabLabel) {
                            var beforeTop = container.getBoundingClientRect().top;
                            document.querySelectorAll('.docmd-tabs[data-tab-sync]').forEach(function (other) {
                                if (other === container) return;
                                var otherGroup = other.getAttribute('data-tab-sync');
                                if (otherGroup !== syncGroup && syncGroup !== 'auto' && otherGroup !== 'auto') return;
                                var otherItems = Array.prototype.slice.call(
                                    other.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item')
                                );
                                var matchIdx = otherItems.findIndex(function (it) {
                                    return it.getAttribute('data-tab-label') === tabLabel;
                                });
                                if (matchIdx !== -1) activateTab(other, matchIdx);
                            });
                            var delta = container.getBoundingClientRect().top - beforeTop;
                            if (Math.abs(delta) > 1) window.scrollBy(0, delta);
                        }
                    }
                }
                return;
            }

            // 2. Diff Unified / Split Toggle
            var diffBtn = e.target.closest('.docmd-diff-mode-btn');
            if (diffBtn) {
                var diffBox = diffBtn.closest('.docmd-diff');
                var mode = diffBtn.getAttribute('data-diff-mode');
                if (diffBox && (mode === 'unified' || mode === 'split')) {
                    diffBox.setAttribute('data-diff-view', mode);
                    diffBox.querySelectorAll('.docmd-diff-mode-btn').forEach(function (b) {
                        b.classList.toggle('active', b === diffBtn);
                    });
                }
                return;
            }

            // 3. Color Blocks Click-to-Copy
            var colorCard = e.target.closest('.docmd-color-card[data-copy-color]');
            if (colorCard) {
                var val = colorCard.getAttribute('data-copy-color') || '';
                var hint = colorCard.querySelector('.docmd-color-copy-hint');
                var hexEl = colorCard.querySelector('.docmd-color-hex');
                var isCompact = Boolean(colorCard.closest('.docmd-colors.is-compact'));
                if (val) {
                    var prevHex = hexEl ? hexEl.textContent : '';
                    var done = function () {
                        colorCard.classList.add('is-copied');
                        if (hint) hint.textContent = 'Copied';
                        if (isCompact && hexEl) hexEl.textContent = 'Copied!';
                        setTimeout(function () {
                            colorCard.classList.remove('is-copied');
                            if (hint) hint.textContent = 'Copy';
                            if (isCompact && hexEl) hexEl.textContent = prevHex;
                        }, 1400);
                    };
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(val).then(done).catch(done);
                    } else {
                        done();
                    }
                }
                return;
            }
        });

        // 4. Accordion Group Exclusive Mode
        document.addEventListener('toggle', function (e) {
            var details = e.target;
            if (!details || details.tagName !== 'DETAILS' || !details.open) return;
            var group = details.closest('.docmd-accordion-group[data-accordion-exclusive="true"]');
            if (!group) return;
            group.querySelectorAll('details[open]').forEach(function (other) {
                if (other !== details) other.removeAttribute('open');
            });
        }, true);

        // 5. Live Theme & Palette Sync from Host Shell
        window.addEventListener('message', function (e) {
            if (!e.data) return;
            if (e.data.type === 'docmd-live:theme') {
                var nextTheme = e.data.theme === 'dark' ? 'dark' : 'light';
                document.documentElement.classList.add('docmd-theme-melting');
                document.documentElement.setAttribute('data-theme', nextTheme);
                var lightLink = document.getElementById('hljs-light');
                var darkLink = document.getElementById('hljs-dark');
                if (lightLink && darkLink) {
                    lightLink.disabled = nextTheme === 'dark';
                    darkLink.disabled = nextTheme === 'light';
                }
                if (typeof window.__docmdRenderMermaid === 'function') {
                    window.__docmdRenderMermaid();
                }
                setTimeout(function () {
                    document.documentElement.classList.remove('docmd-theme-melting');
                }, 420);
            } else if (e.data.type === 'docmd-live:palette') {
                var nextPalette = e.data.palette || 'default';
                if (nextPalette === 'default') {
                    document.documentElement.removeAttribute('data-palette');
                } else {
                    document.documentElement.setAttribute('data-palette', nextPalette);
                }
            }
        });

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initCopyCodeButtons);
        } else {
            initCopyCodeButtons();
        }
    })();
    <\/script>
    `;

    const hasPlayground = result.htmlContent.includes('docmd-playground');
    const playgroundCss = hasPlayground ? `<link rel="stylesheet" href="${assetsRoot}/css/docmd-playground.css">` : '';
    const playgroundScript = hasPlayground ? `<script src="${assetsRoot}/js/docmd-playground.js"></script>` : '';
    const paletteAttr = palette !== 'default' ? ` data-palette="${escapeAttr(palette)}"` : '';

    return `<!DOCTYPE html>
<html lang="en" data-theme="${appearance}"${paletteAttr}>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeAttr(result.frontmatter.title || 'Live Preview')}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap">
    <script>
        window.DOCMD_APPEARANCE = "${appearance}";
        window.docmd = window.docmd || {};
        window.docmd.version = "${LIVE_VERSION}";
        window.docmd.var = window.docmd.var || {
            _store: {
                docmd: { version: "${LIVE_VERSION}", buildYear: String(new Date().getFullYear()) },
                version: "${LIVE_VERSION}",
                DOCMD_VERSION: "${LIVE_VERSION}"
            },
            get: function(k) {
                if (!k || typeof k !== 'string') return undefined;
                if (k in this._store) return this._store[k];
                if (k === 'docmd.version') return this._store.docmd.version;
                if (k === 'docmd.buildYear') return this._store.docmd.buildYear;
                if (k === 'docmd') return this._store.docmd;
                return undefined;
            },
            set: function(k, v) { this._store[k] = v; },
            all: function() { return this._store; }
        };
    </script>
    <link rel="stylesheet" href="${assetsRoot}/css/docmd-main.css?v=live">
    <link rel="stylesheet" href="${assetsRoot}/css/docmd-containers.css?v=live">
    <link rel="stylesheet" href="${assetsRoot}/css/docmd-blog.css?v=live">
    <link rel="stylesheet" href="${assetsRoot}/css/docmd-palettes.css?v=live">
    <link id="hljs-light" rel="stylesheet" href="${assetsRoot}/css/docmd-highlight-light.css?v=live"${appearance === 'dark' ? ' disabled' : ''}>
    <link id="hljs-dark" rel="stylesheet" href="${assetsRoot}/css/docmd-highlight-dark.css?v=live"${appearance === 'light' ? ' disabled' : ''}>
    <link rel="stylesheet" href="${assetsRoot}/css/docmd-live-preview.css?v=live">
    <script>${themeInitScript}</script>
    ${katexCss}
    ${playgroundCss}
</head>
<body class="docmd-v2 docmd-live-body">
    <main class="docmd-prose docmd-live-prose">
${result.htmlContent}
    </main>
${interactivityScript}
${mermaidScript}
${playgroundScript}
</body>
</html>`;
}

import { highlightDocmd } from './docmd-highlighter.js';

export { compile, highlightDocmd as highlight };
