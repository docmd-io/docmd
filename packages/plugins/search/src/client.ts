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

import * as SemanticSearch from './semantic-client.js';

export {};

declare global {
    interface Window {
        DOCMD_SITE_ROOT?: string;
        DOCMD_ROOT?: string;
        lastFocusedElement?: HTMLElement | null;
        closeDocmdSearch?: () => void;
    }
}
declare const MiniSearch: any;

(function () {
    if ((window as any).__docmdSearchLoaded) return;
    (window as any).__docmdSearchLoaded = true;
    let miniSearch: any = null;
    let miniSearchPromise: Promise<void> | null = null;
    let isSemanticMode = false;  // Track if semantic search is active
    let isIndexLoaded = false;
    let loadedIndexUrl = '';
    let selectedIndex = -1;
    const activeVersionFilters = new Set<string>();
    let globalAllVersions: string[] = [];
    const globalVersionColors: Record<string, {bg: string, fg: string, border?: string, tone?: string}> = {};

    function initSearch() {
        const searchModal = document.getElementById('docmd-search-modal') as HTMLElement;
        const searchInput = document.getElementById('docmd-search-input') as HTMLInputElement;
        const searchResults = document.getElementById('docmd-search-results') as HTMLElement;

        if (!searchModal || !searchInput || !searchResults) return;

        // showFilters: hide version filter bar when explicitly set to false
        const showFilters = searchModal.dataset.showFilters !== 'false';

        // Read translated strings from data attributes (injected server-side per locale)
        const strings = {
            initial: searchModal.dataset.searchInitial || 'Type to start searching...',
            noResults: searchModal.dataset.searchNoResults || 'No results found.',
            error: searchModal.dataset.searchError || 'Failed to load search index.',
            offline: searchModal.dataset.searchOffline || 'Search requires a web server. Open this site via http://localhost instead of file:// to enable search.',
            offlineBuild: searchModal.dataset.searchOfflineBuild || 'Search is disabled because these docs were built with the --offline flag. Rebuild the site without the flag to enable search.'
        };

        // Extract known locales from link hreflang tags
        const hreflangLinks = document.querySelectorAll('link[hreflang]');
        const knownLocales = new Set<string>();
        hreflangLinks.forEach(link => {
            const lang = link.getAttribute('hreflang');
            if (lang && lang !== 'x-default') knownLocales.add(lang);
        });

        // Determine the canonical siteBase (including any subpath/repository prefix).
        // If window.DOCMD_SITE_ROOT is set and is not the default '/', use it directly.
        // Otherwise, resolve the relative window.DOCMD_ROOT to deduce the absolute URL pathname.
        let siteBase = '/';
        let baseUrl = '';
        let ROOT_PATH = '';
        let searchIndexUrl = '';

        function updateSearchPaths() {
            // Prefer the build-time absolute site root when one is available (layout.ejs injects
            // config.base as window.DOCMD_SITE_ROOT). It is authoritative: a base that itself ends
            // in a version-looking segment (e.g. /docs/v1.2.3/) must NOT have that segment stripped,
            // which the relative-root deduction below would do. Only an absolute value is trusted:
            // the search page template (docmd-search.ejs) assigns a *relative* root to the same
            // variable, and older builds don't set it at all — both fall back to the deduction.
            const injectedRoot = (window.DOCMD_SITE_ROOT || '').trim();
            if (injectedRoot.startsWith('/') && injectedRoot !== '/') {
                siteBase = injectedRoot.endsWith('/') ? injectedRoot : injectedRoot + '/';
                baseUrl = new URL(siteBase, window.location.href).href;
                ROOT_PATH = baseUrl;
            } else {
            // Always resolve the relative window.DOCMD_ROOT to deduce the absolute URL pathname dynamically.
            // This ensures that when the site is running on a different domain or server, search indexes resolve correctly.
            const projectRootUrl = new URL(window.DOCMD_ROOT || './', window.location.href);
            let projectRootPath = projectRootUrl.pathname;
            if (!projectRootPath.endsWith('/')) projectRootPath += '/';

            // Respect explicitly configured base path so path segments that belong to base are preserved
            const configuredBase = (window as any).DOCMD_BASE || '/';
            const configuredBaseUrl = new URL(configuredBase, window.location.href);
            const configuredBaseSegments = configuredBaseUrl.pathname.split('/').filter(Boolean);
            const minBaseLength = configuredBaseSegments.length;

            const segments = projectRootPath.split('/').filter(Boolean);
            let checkIdx = segments.length - 1;
            while (checkIdx >= minBaseLength) {
                const seg = segments[checkIdx];
                const isLocale = knownLocales.has(seg);
                const isVersion = /^v\d+/.test(seg) || seg === 'latest' || seg === 'stable';

                if (isLocale || isVersion) {
                    checkIdx--;
                } else {
                    break;
                }
            }

            const baseSegments = segments.slice(0, checkIdx + 1);
            siteBase = '/' + baseSegments.join('/') + '/';
            if (siteBase === '//') siteBase = '/';
            if (!siteBase.endsWith('/')) siteBase += '/';

            baseUrl = new URL(siteBase, window.location.href).href;
            ROOT_PATH = baseUrl;
            }

            // Determine the locale-specific search index path.
            // Extract the locale prefix of the current URL based on our computed siteBase
            const currentPath = window.location.pathname;
            const pathAfterBase = currentPath.startsWith(siteBase) 
                ? currentPath.slice(siteBase.length) 
                : currentPath.replace(/^\//, '');
            const firstSegment = pathAfterBase.split('/')[0];
            
            const localePrefix = knownLocales.has(firstSegment) ? firstSegment + '/' : '';
            searchIndexUrl = baseUrl + '_docmd-search/' + localePrefix + 'search-index.json';
        }

        // Initialize paths once at startup
        updateSearchPaths();

        function escapeHtml(str: any): string {
            const s = typeof str === 'string' ? str : String(str || '');
            return s.replace(/[&<>"']/g, m => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[m] as string);
        }

        function getSnippet(text: string | undefined, query: string): string {
            if (!text) return '';
            const terms = query.split(/\s+/).filter(t => t.length > 2);
            let bestIndex = -1;
            for (const term of terms) {
                const idx = text.toLowerCase().indexOf(term.toLowerCase());
                if (idx >= 0) { bestIndex = idx; break; }
            }
            const start = Math.max(0, bestIndex - 60);
            const end = Math.min(text.length, bestIndex + 60);
            let snippet = text.substring(start, end);
            if (start > 0) snippet = '...' + snippet;
            if (end < text.length) snippet += '...';

            snippet = escapeHtml(snippet);

            // Then apply highlighting marks (escape terms to match escaped snippet)
            const safeTerms = terms.map(t => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
            if (safeTerms) {
                snippet = snippet.replace(new RegExp(`(${safeTerms})`, 'gi'), '<mark>$1</mark>');
            }
            return snippet;
        }

        // 1. Open/Close Logic
        function openSearch() {
            updateSearchPaths();

            if (loadedIndexUrl !== searchIndexUrl) {
                isIndexLoaded = false;
                isSemanticMode = false;
                miniSearch = null;
                activeVersionFilters.clear();
                const filterContainer = document.getElementById('docmd-global-search-filters');
                if (filterContainer) filterContainer.remove();
            }

            searchModal.style.display = 'flex';
            window.lastFocusedElement = document.activeElement as HTMLElement | null;
            const isInert = searchInput.hasAttribute('inert') || searchInput.closest('[inert]') !== null;
            if (!isInert) {
                setTimeout(() => searchInput.focus(), 50);
            }

            if (!searchInput.value.trim()) {
                const sanitized = `<div class="search-initial">${escapeHtml(strings.initial)}</div>`;
                searchResults.innerHTML = sanitized;
                selectedIndex = -1;
            }
            if (!isIndexLoaded) loadIndex();
        }

        function closeSearch() {
            searchModal.style.display = 'none';
            if (window.lastFocusedElement) window.lastFocusedElement.focus();
            selectedIndex = -1;
        }

        // --- Event Delegation for Triggers (Survives SPA) ---
        document.addEventListener('click', (e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('.docmd-search-trigger')) {
                e.preventDefault();
                openSearch();
            }
            if (target === searchModal || target?.closest('.docmd-search-close')) {
                closeSearch();
            }
        });

        // 2. Keyboard Navigation
        document.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                searchModal.style.display === 'flex' ? closeSearch() : openSearch();
            }

            if (searchModal.style.display === 'flex') {
                const items = searchResults.querySelectorAll('.search-result-item') as NodeListOf<HTMLElement>;
                if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { selectedIndex = (selectedIndex + 1) % items.length; updateSelection(items); } }
                else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { selectedIndex = (selectedIndex - 1 + items.length) % items.length; updateSelection(items); } }
                else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (selectedIndex >= 0 && items[selectedIndex]) items[selectedIndex].click();
                    else if (items.length > 0) items[0].click();
                }
            }
        });

        function updateSelection(items: NodeListOf<HTMLElement>) {
            items.forEach((item, idx) => {
                item.classList.toggle('selected', idx === selectedIndex);
                if (idx === selectedIndex) item.scrollIntoView({ block: 'nearest' });
            });
        }

        // Lazy-load the local MiniSearch UMD bundle the first time keyword search runs.
        // Derived from the active docmd-search.js <script> src so subpaths, versioned
        // directories, and shared asset bases all resolve identically.
        function ensureMiniSearch(): Promise<void> {
            if (typeof (window as any).MiniSearch !== 'undefined') return Promise.resolve();
            if (miniSearchPromise) return miniSearchPromise;
            miniSearchPromise = new Promise<void>((resolve, reject) => {
                const selfScript = document.querySelector('script[src*="docmd-search.js"]') as HTMLScriptElement | null;
                let src = `${ROOT_PATH}assets/js/vendor/minisearch.js`;
                if (selfScript?.src) {
                    src = selfScript.src.replace(/docmd-search\.js(\?.*)?$/, 'vendor/minisearch.js$1');
                }
                const el = document.createElement('script');
                el.src = src;
                el.async = true;
                el.onload = () => resolve();
                el.onerror = () => {
                    miniSearchPromise = null;
                    reject(new Error('Failed to load MiniSearch runtime'));
                };
                document.head.appendChild(el);
            });
            return miniSearchPromise;
        }

        // 3. Index Loading - fetches locale-specific index
        async function loadIndex() {
            // file:// detection: browsers block fetch() from file:// URLs for
            // security (CORS). Show a helpful message instead of the generic
            // "Failed to load" error. The user needs to serve the site via a
            // local HTTP server (e.g. `npx serve site`) for search to work.
            if (searchModal.dataset.offlineBuild === 'true') {
                const sanitized = `<div class="search-error">${escapeHtml(strings.offlineBuild)}</div>`;
                searchResults.innerHTML = sanitized;
                return;
            }

            if (window.location.protocol === 'file:') {
                const sanitized = `<div class="search-error">${escapeHtml(strings.offline)}</div>`;
                searchResults.innerHTML = sanitized;
                return;
            }

            // Semantic search is active when the build-time flag is set.
            // The build pipeline computes semanticUsable at config time and
            // stamps data-semantic="true" on the modal. We no longer run a
            // runtime HEAD probe: it caused a 404 on every keyword-only page
            // load, and the only case it covered (semantic deps installed
            // mid-build after pages were rendered) resolves on the next rebuild,
            // which dev mode triggers automatically.
            const useSemantic = searchModal.dataset.semantic === 'true';

            try {
                if (useSemantic) {
                    // ── Semantic search path ──────────────────────────────────
                    const ctx: SemanticSearch.SemanticSearchContext = {
                        siteBase,
                        ROOT_PATH,
                        searchResults,
                        strings,
                        activeVersionFilters,
                        globalAllVersions,
                        globalVersionColors,
                        selectedIndex,
                        updateSelection,
                        showConfidence: searchModal.dataset.showConfidence === 'true'
                    };

                    await SemanticSearch.loadSemanticIndex(ctx);
                    
                    // Render version filters if versions were loaded and filters are enabled
                    if (globalAllVersions.length > 0 && showFilters) {
                        renderGlobalFilters();
                    }

                    isSemanticMode = true;
                    isIndexLoaded = true;
                    loadedIndexUrl = searchIndexUrl;
                    if (searchInput.value.trim()) searchInput.dispatchEvent(new Event('input'));
                    return;
                }

                // ── Keyword search path (default) ─────────────────────────────
                // Fetch the index JSON and lazy-load MiniSearch in parallel so opening
                // search adds zero extra round-trip latency while keeping initial page
                // loads free of the MiniSearch runtime.
                const [response] = await Promise.all([fetch(searchIndexUrl), ensureMiniSearch()]);
                if (response.headers.get("content-type")?.includes("text/html")) throw new Error("Invalid content type");
                if (!response.ok) throw new Error(String(response.status));

                const indexData = await response.json();
                
                // Extract all versions globally from the raw MiniSearch index data (newest first)
                const docs = indexData.storedFields || {};
                globalAllVersions = [...new Set(Object.values(docs).map((d: any) => d.version).filter(Boolean))] as string[];
                globalAllVersions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' }));

                // Monochrome accent shade gradient: latest version = richest solid shade,
                // older versions step monotonically down to the lightest soft tint of the active template/palette accent.
                const totalVersions = Math.max(1, globalAllVersions.length);
                globalAllVersions.forEach((v, i) => {
                    if (i === 0) {
                        globalVersionColors[v] = {
                            bg: 'var(--search-accent, var(--accent-color, var(--summer-accent, var(--link-color, #2563eb))))',
                            fg: 'var(--search-solid-fg, #ffffff)',
                            border: 'var(--search-accent, var(--accent-color, var(--summer-accent, var(--link-color, #2563eb))))',
                            tone: 'solid'
                        };
                    } else {
                        const t = totalVersions <= 2 ? 0.55 : (totalVersions - 1 - i) / (totalVersions - 2);
                        const bgPct = Math.round(6 + t * 36);      // 42% -> 6%
                        const borderPct = Math.round(8 + t * 28);  // 36% -> 8%
                        const fgPct = Math.round(52 + t * 48);     // 100% -> 52%
                        globalVersionColors[v] = {
                            bg: `color-mix(in srgb, var(--search-accent, var(--accent-color, var(--summer-accent, var(--link-color, #2563eb)))) ${bgPct}%, transparent)`,
                            fg: `color-mix(in srgb, var(--search-accent, var(--accent-color, var(--summer-accent, var(--link-color, #2563eb)))) ${fgPct}%, var(--text-muted, var(--summer-fg-muted, #64748b)))`,
                            border: `color-mix(in srgb, var(--search-accent, var(--accent-color, var(--summer-accent, var(--link-color, #2563eb)))) ${borderPct}%, transparent)`,
                            tone: 'soft'
                        };
                    }
                });

                const CJK_AND_SPACELESS_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f\uac00-\ud7af\u1100-\u11ff\u3130-\u318f\u0e00-\u0e7f\u0e80-\u0eff\u1780-\u17ff\u1000-\u109f\u0f00-\u0fff]/g;
                miniSearch = MiniSearch.loadJS(indexData, {
                    fields: ['title', 'headings', 'text'],
                    storeFields: ['title', 'id', 'text', 'version'],
                    tokenize: (text: string) => {
                        const spaced = text.replace(CJK_AND_SPACELESS_REGEX, ' $& ');
                        const defaultTokenize = MiniSearch.getDefault ? MiniSearch.getDefault('tokenize') : null;
                        return defaultTokenize ? defaultTokenize(spaced) : spaced.toLowerCase().split(/[^a-zA-Z0-9_'\u00C0-\u017F\u00d0\u00f0\u00df\u00f8\u00e6\u0153\u03ac-\u03ce\u0400-\u04ff]+/u).filter(Boolean);
                    },
                    searchOptions: { fuzzy: 0.2, prefix: true, boost: { title: 2, headings: 1.5 } }
                });
                
                console.log('[docmd-search] Index loaded. Versions found:', globalAllVersions.length);
                if (globalAllVersions.length > 0 && showFilters) {
                    renderGlobalFilters();
                }
                isIndexLoaded = true;
                loadedIndexUrl = searchIndexUrl;
                if (searchInput.value.trim()) searchInput.dispatchEvent(new Event('input'));
            } catch {
                const sanitized = `<div class="search-error">${escapeHtml(strings.error)}</div>`;
                searchResults.innerHTML = sanitized;
            }
        }

        function renderGlobalFilters() {
            if (globalAllVersions.length === 0 || !showFilters) return;
            let filterContainer = document.getElementById('docmd-global-search-filters');
            if (!filterContainer) {
                filterContainer = document.createElement('div');
                filterContainer.id = 'docmd-global-search-filters';
                filterContainer.className = 'docmd-search-filters';
                searchResults.parentNode?.insertBefore(filterContainer, searchResults);
            }

            const sanitized = globalAllVersions.map((v, idx) => {
                const vc = globalVersionColors[v];
                const isActive = activeVersionFilters.has(v);
                const isDimmed = activeVersionFilters.size > 0 && !isActive;
                const icon = isActive
                    ? `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
                    : '';
                return `<button type="button" class="search-filter-tag${isActive ? ' active' : ''}${isDimmed ? ' dimmed' : ''}" data-version="${escapeHtml(v)}" data-version-rank="${idx}" data-version-tone="${vc.tone || (idx === 0 ? 'solid' : 'soft')}" style="--v-bg:${vc.bg};--v-fg:${vc.fg};--v-border:${vc.border || 'transparent'};background:${vc.bg};color:${vc.fg};border-color:${vc.border || 'transparent'};">
                    ${icon}<span>${escapeHtml(v)}</span>
                </button>`;
            }).join('');
            filterContainer.innerHTML = sanitized;

            filterContainer.querySelectorAll('.search-filter-tag').forEach(tag => {
                tag.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const v = (tag as HTMLElement).dataset.version!;
                    if (activeVersionFilters.has(v)) activeVersionFilters.delete(v);
                    else activeVersionFilters.add(v);
                    renderGlobalFilters();
                    if (searchInput.value.trim()) searchInput.dispatchEvent(new Event('input'));
                });
            });
        }

        searchInput.addEventListener('input', (e) => {
            const query = (e.target as HTMLInputElement).value.trim();
            selectedIndex = -1;
            if (!query) { 
                const sanitized = `<div class="search-initial">${escapeHtml(strings.initial)}</div>`;
                searchResults.innerHTML = sanitized; 
                return; 
            }
            if (!isIndexLoaded) return;

            // ── Semantic mode ────────────────────────────────────────────────
            if (isSemanticMode) {
                const ctx: SemanticSearch.SemanticSearchContext = {
                    siteBase,
                    ROOT_PATH,
                    searchResults,
                    strings,
                    activeVersionFilters,
                    globalAllVersions,
                    globalVersionColors,
                    selectedIndex,
                    updateSelection,
                    showConfidence: searchModal.dataset.showConfidence === 'true'
                };
                SemanticSearch.performSemanticSearch(query, ctx);
                return;
            }

            // ── Keyword mode (MiniSearch) ────────────────────────────────────
            let results = miniSearch.search(query);
            
            if (activeVersionFilters.size > 0) {
                results = results.filter((r: any) => activeVersionFilters.has(r.version));
            }

            if (results.length === 0) {
                const sanitized = `<div class="search-no-results">${activeVersionFilters.size > 0 ? 'No results match the selected filters.' : escapeHtml(strings.noResults)}</div>`;
                searchResults.innerHTML = sanitized;
                return;
            }

            const sanitized = results.slice(0, 10).map((result: any, index: number) => {
                const snippet = getSnippet(result.text, query);
                // Strip leading slash to avoid double-slash when concatenating with ROOT_PATH
                const cleanId = result.id.startsWith('/') ? result.id.slice(1) : result.id;
                // Sanitize: collapse any accidental double slashes (except after protocol)
                const linkHref = `${ROOT_PATH}${cleanId}`.replace(/([^:])\/\/+/g, '$1/');
                const vc = result.version ? globalVersionColors[result.version] : null;
                const vRank = result.version ? Math.max(0, globalAllVersions.indexOf(result.version)) : 0;
                const versionBadge = result.version && vc
                    ? `<div class="search-result-meta"><span class="search-result-version" data-version-rank="${vRank}" data-version-tone="${vc.tone || (vRank === 0 ? 'solid' : 'soft')}" style="--v-bg:${vc.bg};--v-fg:${vc.fg};--v-border:${vc.border || 'transparent'};background:${vc.bg};color:${vc.fg};border-color:${vc.border || 'transparent'}">${escapeHtml(result.version)}</span></div>`
                    : '';
                return `
                    <a href="${linkHref}" class="search-result-item" data-index="${index}">
                        <div class="search-result-title">${escapeHtml(result.title)}${versionBadge}</div>
                        <div class="search-result-preview">${snippet}</div>
                    </a>`;
            }).join('');
            searchResults.innerHTML = sanitized;

            searchResults.querySelectorAll('.search-result-item').forEach((item, idx) => {
                item.addEventListener('mouseenter', () => { selectedIndex = idx; updateSelection(searchResults.querySelectorAll('.search-result-item') as NodeListOf<HTMLElement>); });
            });
        });

        // Close search when clicking a link (Important for SPA!)
        searchResults.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('.search-result-item')) closeSearch();
        });

        window.closeDocmdSearch = closeSearch;
        (window as any).docmdSearch = {
            search: async (query: string, options?: { version?: string; versions?: string[]; filter?: (doc: any) => boolean }) => {
                if (!isIndexLoaded) await loadIndex();
                if (miniSearch) {
                    const searchOpts: any = {};
                    if (options?.filter) {
                        searchOpts.filter = options.filter;
                    } else if (options?.version) {
                        const targetV = options.version.toLowerCase().trim().replace(/^v/, '');
                        searchOpts.filter = (doc: any) => {
                            const docV = String(doc.version || '').toLowerCase().trim().replace(/^v/, '');
                            const docId = String(doc.id || '').toLowerCase().trim();
                            if (docV === targetV || docV.startsWith(targetV)) return true;
                            if (targetV.length === 2 && docV.replace(/\./g, '').startsWith(targetV)) return true;
                            return docId.startsWith(`${targetV}/`) || docId.includes(`/${targetV}/`) || docId.startsWith(`v${targetV}/`) || docId.includes(`/v${targetV}/`);
                        };
                    } else if (Array.isArray(options?.versions) && options.versions.length > 0) {
                        const targets = new Set(options.versions.map(v => v.toLowerCase().trim().replace(/^v/, '')));
                        searchOpts.filter = (doc: any) => {
                            const docV = String(doc.version || '').toLowerCase().trim().replace(/^v/, '');
                            const docId = String(doc.id || '').toLowerCase().trim();
                            for (const targetV of targets) {
                                if (docV === targetV || docV.startsWith(targetV)) return true;
                                if (targetV.length === 2 && docV.replace(/\./g, '').startsWith(targetV)) return true;
                                if (docId.startsWith(`${targetV}/`) || docId.includes(`/${targetV}/`) || docId.startsWith(`v${targetV}/`) || docId.includes(`/v${targetV}/`)) return true;
                            }
                            return false;
                        };
                    }
                    return miniSearch.search(query, searchOpts).map((r: any) => ({
                        title: r.title,
                        id: r.id,
                        version: r.version,
                        snippet: getSnippet(r.text, query),
                        text: r.text
                    }));
                }
                return [];
            }
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSearch);
    } else {
        initSearch();
    }
})();