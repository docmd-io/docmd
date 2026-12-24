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

/**
 * --------------------------------------------------------------------
 * docmd : Client-Side Application Logic (SPA Router & UI)
 * --------------------------------------------------------------------
 */

/* global CSS */

(function () {

  // Idempotency guard. Some servers (e.g. `serve` with SPA fallback) can
  // request this same script twice — once at the page-relative URL, once
  // at the site root — and both copies execute. Without this guard, every
  // click handler (toggle, SPA nav, copy code, etc.) would bind twice and
  // every nav action would fire two times, silently breaking the sidebar.
  if (window.__docmdMainLoaded) return;
  window.__docmdMainLoaded = true;

  function findTargetElement(hash) {
    if (!hash) return null;
    const cleanHash = hash.substring(1);
    if (!cleanHash) return null;
    try {
      let target = document.getElementById(cleanHash) || document.querySelector(hash);
      if (target) return target;
      target = document.querySelector('[id$="-' + CSS.escape(cleanHash) + '"]');
      if (target) return target;
    } catch (_e) { /* ignore */ }
    return null;
  }

  let _pendingNavToggleEl = null;
  let _pendingNavToggleExpanded = null;

  function normalizePathnameForCompare(rawHref) {
    try {
      const u = new URL(rawHref, window.location.href);
      if (u.origin !== window.location.origin) return null;
      let p = u.pathname.replace(/\/index\.html$/i, '');
      while (p.endsWith('/')) p = p.slice(0, -1);
      return p || '/';
    } catch {
      return null;
    }
  }

  // 1. EVENT DELEGATION
  document.addEventListener('click', (e) => {
    // Universal Collapsible Navigation (works across Default, Classic, Summer, and custom templates)
    // - Chevron (.collapse-icon-wrapper): toggle accordion only, never navigate.
    // - Dummy <span class="nav-group">: toggle accordion.
    // - Linked <a class="nav-group">: toggle accordion AND open the page (skip redundant reload if already on that page).
    const chevronTrigger = e.target.closest('.collapse-icon-wrapper');
    const navTrigger = chevronTrigger || e.target.closest('span.nav-group, a.nav-group');
    if (navTrigger) {
      const item = navTrigger.closest('li.collapsible');
      if (item) {
        const nextExpanded = !item.classList.contains('expanded');
        const isChevron = Boolean(chevronTrigger);
        const isDummySpan = navTrigger.tagName === 'SPAN';

        if (isChevron || isDummySpan) {
          e.preventDefault();
          if (isChevron) e.stopPropagation();
          item.classList.toggle('expanded', nextExpanded);
          item.setAttribute('aria-expanded', String(nextExpanded));
          return;
        }

        // Real <a class="nav-group"> (with modifier keys, let browser open new tab undisturbed)
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
          const anchor = navTrigger.closest('a');
          const hrefAttr = anchor ? anchor.getAttribute('href') : null;
          const targetAttr = (anchor ? (anchor.getAttribute('target') || '') : '').replace(/^["']|["']$/g, '');
          if (anchor && hrefAttr && targetAttr !== '_blank') {
            item.classList.toggle('expanded', nextExpanded);
            item.setAttribute('aria-expanded', String(nextExpanded));

            const targetNorm = normalizePathnameForCompare(anchor.href);
            const currentNorm = normalizePathnameForCompare(window.location.href);
            let hasHashDiff = false;
            try {
              const tu = new URL(anchor.href, window.location.href);
              hasHashDiff = Boolean(tu.hash && tu.hash !== window.location.hash);
            } catch { /* ignore */ }

            if (targetNorm && currentNorm && targetNorm === currentNorm && !hasHashDiff) {
              e.preventDefault();
              return;
            }
            _pendingNavToggleEl = item;
            _pendingNavToggleExpanded = nextExpanded;
          }
        }
      }
    }

    // Auto-close mobile drawer when tapping a real leaf page link inside the sidebar
    // Also clear any stale parent nav toggle intent so clicking a child NEVER collapses its parent
    const sidebarLink = e.target.closest('.sidebar-nav a:not(.nav-group)');
    if (sidebarLink && !e.target.closest('.collapse-icon-wrapper')) {
      _pendingNavToggleEl = null;
      _pendingNavToggleExpanded = null;
      document.querySelector('.sidebar')?.classList.remove('mobile-expanded');
      document.body.classList.remove('mobile-nav-open');
    }

    // Morphing Circular Page-Action Pills (Copy, Export, Ask AI) with viewport-safe clamping
    const actionTrigger = e.target.closest('.docmd-action-trigger');
    if (actionTrigger) {
      e.preventDefault();
      e.stopPropagation();
      const pill = actionTrigger.closest('.docmd-action-pill');
      const wasOpen = pill.classList.contains('open');
      document.querySelectorAll('.docmd-action-pill.open').forEach(p => {
        p.classList.remove('open');
        const btn = p.querySelector('.docmd-action-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        const m = p.querySelector('.docmd-action-menu');
        if (m) {
          m.style.position = '';
          m.style.left = '';
          m.style.right = '';
          m.style.top = '';
          m.style.bottom = '';
          m.style.maxHeight = '';
          m.style.zIndex = '';
        }
      });
      if (!wasOpen) {
        pill.classList.add('open');
        actionTrigger.setAttribute('aria-expanded', 'true');
        requestAnimationFrame(() => syncOpenDropdowns());
      }
      return;
    }

    if (!e.target.closest('.docmd-action-pill')) {
      document.querySelectorAll('.docmd-action-pill.open').forEach(p => {
        p.classList.remove('open');
        const btn = p.querySelector('.docmd-action-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        const m = p.querySelector('.docmd-action-menu');
        if (m) {
          m.style.position = '';
          m.style.left = '';
          m.style.right = '';
          m.style.top = '';
          m.style.bottom = '';
          m.style.maxHeight = '';
          m.style.zIndex = '';
        }
      });
    }

    // TOC Bottom Utility Dock: Git Commit History inline view + Back button + Scroll-to-Top
    const tocGitBtn = e.target.closest('.toc-git-trigger');
    if (tocGitBtn) {
      e.preventDefault();
      const dock = tocGitBtn.closest('.toc-bottom-dock');
      if (dock) dock.setAttribute('data-dock-view', 'history');
      return;
    }

    const tocBackBtn = e.target.closest('.toc-dock-back-btn');
    if (tocBackBtn) {
      e.preventDefault();
      const dock = tocBackBtn.closest('.toc-bottom-dock');
      if (dock) dock.setAttribute('data-dock-view', 'main');
      return;
    }

    const scrollTopBtn = e.target.closest('.docmd-scroll-top-btn');
    if (scrollTopBtn) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Toggles
    if (e.target.closest('.toc-menu-button, .toc-title')) {
      document.querySelector('.toc-container')?.classList.toggle('mobile-expanded');
    }
    if (e.target.closest('.sidebar-menu-button')) {
      const sb = document.querySelector('.sidebar');
      if (sb) {
        const isOpen = sb.classList.toggle('mobile-expanded');
        document.body.classList.toggle('mobile-nav-open', isOpen);
      }
    }
    if (e.target.closest('.docmd-sidebar-backdrop')) {
      document.querySelector('.sidebar')?.classList.remove('mobile-expanded');
      document.body.classList.remove('mobile-nav-open');
    }
    if (e.target.closest('#sidebar-toggle-button')) {
      document.body.classList.toggle('sidebar-collapsed');
      localStorage.setItem('docmd-sidebar-collapsed', document.body.classList.contains('sidebar-collapsed'));
    }

    // Tabs & Code-Group System (with language-agnostic cross-page sync)
    const tabItem = e.target.closest('.docmd-tabs-nav-item');
    if (tabItem) {
      const tabsContainer = tabItem.closest('.docmd-tabs');
      if (tabsContainer) {
        const navItems = Array.from(tabsContainer.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item'));
        const index = navItems.indexOf(tabItem);
        if (index !== -1) {
          activateTabContainer(tabsContainer, index);

          const syncGroup = tabsContainer.getAttribute('data-tab-sync');
          const tabLabel = tabItem.getAttribute('data-tab-label');
          if (syncGroup && tabLabel) {
            saveTabSyncPreference(syncGroup, tabLabel);
            // Preserve clicked container's viewport position when syncing blocks above it
            const beforeTop = tabsContainer.getBoundingClientRect().top;
            document.querySelectorAll('.docmd-tabs[data-tab-sync]').forEach((other) => {
              if (other === tabsContainer) return;
              const otherGroup = other.getAttribute('data-tab-sync');
              if (otherGroup !== syncGroup && syncGroup !== 'auto' && otherGroup !== 'auto') return;
              const otherItems = Array.from(other.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item'));
              const matchIdx = otherItems.findIndex(item => item.getAttribute('data-tab-label') === tabLabel);
              if (matchIdx !== -1) {
                activateTabContainer(other, matchIdx);
              }
            });
            const afterTop = tabsContainer.getBoundingClientRect().top;
            const delta = afterTop - beforeTop;
            if (Math.abs(delta) > 1) {
              window.scrollBy(0, delta);
            }
          }
        }
      }
      return;
    }

    // Diff container Unified / Split toggle
    const diffBtn = e.target.closest('.docmd-diff-mode-btn');
    if (diffBtn) {
      const diffBox = diffBtn.closest('.docmd-diff');
      const mode = diffBtn.getAttribute('data-diff-mode');
      if (diffBox && (mode === 'unified' || mode === 'split')) {
        diffBox.setAttribute('data-diff-view', mode);
        diffBox.querySelectorAll('.docmd-diff-mode-btn').forEach(btn => {
          btn.classList.toggle('active', btn === diffBtn);
        });
      }
      return;
    }

    // Color block click-to-copy (::: color / ::: colors)
    const colorCard = e.target.closest('.docmd-color-card[data-copy-color]');
    if (colorCard) {
      const colorVal = colorCard.getAttribute('data-copy-color') || '';
      const hint = colorCard.querySelector('.docmd-color-copy-hint');
      const hexEl = colorCard.querySelector('.docmd-color-hex');
      const isCompact = Boolean(colorCard.closest('.docmd-colors.is-compact'));
      if (colorVal) {
        const prevHex = hexEl ? hexEl.textContent : '';
        const done = () => {
          colorCard.classList.add('is-copied');
          if (hint) hint.textContent = 'Copied';
          if (isCompact && hexEl) hexEl.textContent = 'Copied!';
          setTimeout(() => {
            colorCard.classList.remove('is-copied');
            if (hint) hint.textContent = 'Copy';
            if (isCompact && hexEl) hexEl.textContent = prevHex;
          }, 1500);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(colorVal).then(done).catch(done);
        } else {
          done();
        }
      }
      return;
    }

    function resetDropdownStyles(menu) {
      if (!menu) return;
      menu.style.position = '';
      menu.style.left = '';
      menu.style.right = '';
      menu.style.top = '';
      menu.style.bottom = '';
      menu.style.width = '';
      menu.style.minWidth = '';
      menu.style.maxHeight = '';
      menu.style.zIndex = '';
    }

    function positionDropdown(container) {
      if (!container) return;
      const menu = container.querySelector('.version-dropdown-menu, .language-switcher-menu, .project-switcher-menu');
      const toggle = container.querySelector('.version-dropdown-toggle, .language-switcher-toggle, .project-switcher-toggle');
      if (!menu || !toggle) return;

      resetDropdownStyles(menu);
      if (!container.classList.contains('open')) return;

      const place = () => {
        if (!container.classList.contains('open')) {
          resetDropdownStyles(menu);
          return;
        }
        const toggleRect = toggle.getBoundingClientRect();
        const viewportW = window.innerWidth || document.documentElement.clientWidth;
        const viewportH = window.innerHeight || document.documentElement.clientHeight;
        const margin = 12;
        const gap = 6;

        // Float above scrollable sidebars (e.g. Summer/Default sidebar) so menus are never clipped
        menu.style.position = 'fixed';
        menu.style.zIndex = '2200';
        menu.style.right = 'auto';
        menu.style.bottom = 'auto';

        const desiredMinW = Math.max(toggleRect.width, menu.classList.contains('project-switcher-menu') ? 236 : 168);
        const maxAllowedW = Math.max(160, viewportW - margin * 2);
        menu.style.minWidth = Math.min(desiredMinW, maxAllowedW) + 'px';

        // Measure natural size after applying fixed positioning
        const menuRect = menu.getBoundingClientRect();
        const menuW = Math.min(Math.max(menuRect.width, desiredMinW), maxAllowedW);

        // Horizontal clamping: align with toggle start (or end for right-side controls) and stay inside viewport
        const alignRight = Boolean(container.closest('.header-right, .docmd-options-menu, .menubar-right, .summer-topbar__right, .summer-subnav__right'));
        let left = alignRight ? (toggleRect.right - menuW) : toggleRect.left;
        if (left + menuW > viewportW - margin) {
          left = viewportW - margin - menuW;
        }
        if (left < margin) {
          left = margin;
        }
        menu.style.left = Math.round(left) + 'px';

        // Vertical placement & comfortable scrollable viewport cap (matches project switcher)
        const spaceBelow = viewportH - toggleRect.bottom - gap - margin;
        const spaceAbove = toggleRect.top - gap - margin;
        const openAbove = spaceBelow < 210 && spaceAbove > spaceBelow;
        const availableH = openAbove ? spaceAbove : spaceBelow;
        const maxH = Math.max(132, Math.min(360, Math.floor(availableH)));
        menu.style.maxHeight = maxH + 'px';

        if (openAbove) {
          menu.style.top = 'auto';
          menu.style.bottom = Math.round(viewportH - toggleRect.top + gap) + 'px';
        } else {
          menu.style.bottom = 'auto';
          menu.style.top = Math.round(toggleRect.bottom + gap) + 'px';
        }
      };

      requestAnimationFrame(place);
    }

    function closeAllSwitchers(exceptContainer) {
      document.querySelectorAll('.docmd-version-dropdown.open, .docmd-language-switcher.open, .docmd-project-switcher.open').forEach(d => {
        if (exceptContainer && d === exceptContainer) return;
        d.classList.remove('open');
        const t = d.querySelector('.version-dropdown-toggle, .language-switcher-toggle, .project-switcher-toggle');
        if (t) t.setAttribute('aria-expanded', 'false');
        resetDropdownStyles(d.querySelector('.version-dropdown-menu, .language-switcher-menu, .project-switcher-menu'));
      });
    }

    // Version Dropdown Toggle
    const versionToggle = e.target.closest('.version-dropdown-toggle');
    if (versionToggle) {
      e.preventDefault();
      e.stopPropagation();
      const dropdown = versionToggle.closest('.docmd-version-dropdown');
      closeAllSwitchers(dropdown);
      dropdown.classList.toggle('open');
      versionToggle.setAttribute('aria-expanded', dropdown.classList.contains('open'));
      positionDropdown(dropdown);
      return;
    }

    // Sticky Version Switching (Path Preservation)
    const versionLink = e.target.closest('.version-dropdown-item');
    if (versionLink) {
      if (window.location.protocol === 'file:') {
        return;
      }
      e.preventDefault(); // Prevent default link behavior immediately
      const targetRoot = versionLink.dataset.versionRoot;
      // Use global fallback if undefined (e.g. on 404 pages)
      let currentRoot = window.DOCMD_VERSION_ROOT || '/';

      if (targetRoot && window.location.pathname) {
        let currentPath = window.location.pathname;

        // Adjust currentRoot to include the runtime base path if it doesn't already
        const runtimeBase = (window.DOCMD_BASE || '/').replace(/\/$/, '') + '/';
        let adjustedBase = runtimeBase;
        if (runtimeBase !== '/' && !currentPath.startsWith(runtimeBase)) {
          const baseSegments = runtimeBase.split('/').filter(Boolean);
          if (baseSegments.length === 1) {
            adjustedBase = '/';
          } else {
            let suffix = '';
            for (let i = baseSegments.length - 1; i >= 0; i--) {
              const candidate = '/' + baseSegments.slice(i).join('/') + '/';
              if (currentPath.indexOf(candidate) !== -1) {
                suffix = candidate;
                break;
              }
            }
            if (suffix) {
              adjustedBase = suffix;
            }
          }
        }
        if (currentRoot.startsWith('/')) {
          currentRoot = adjustedBase + currentRoot.substring(1);
        }

        const normCurrentRoot = currentRoot.endsWith('/') ? currentRoot : currentRoot + '/';

        // Only try sticky if we are actually INSIDE the known version path
        if (currentPath.startsWith(normCurrentRoot)) {
          const suffix = currentPath.substring(normCurrentRoot.length);
          const normTargetRoot = targetRoot.endsWith('/') ? targetRoot : targetRoot + '/';
          let targetHref = normTargetRoot + suffix + window.location.hash;
          targetHref = targetHref.replace(/([^:])\/{2,}/g, '$1/'); // Prevent double slashes

          // Smart Switcher: Check if the exact page exists in the target version.
          // Version switches cross a shell boundary (different sidebar/banners/search),
          // so perform a direct navigation rather than an SPA partial swap.
          fetch(targetHref, { method: 'HEAD' })
            .then(response => {
              const finalHref = response.ok ? targetHref : normTargetRoot;
              window.location.href = finalHref;
            })
            .catch(() => {
              window.location.href = normTargetRoot;
            });
          return;
        }
      }
      // If we are outside the root (or targetRoot is missing), just use the href defined in the link
      window.location.href = versionLink.href;
    }

    // Close Dropdown if clicked outside
    if (!e.target.closest('.docmd-version-dropdown, .docmd-language-switcher, .docmd-project-switcher')) {
      closeAllSwitchers(null);
    }
    const langToggle = e.target.closest('.language-switcher-toggle');
    if (langToggle) {
      e.preventDefault();
      e.stopPropagation();
      const dropdown = langToggle.closest('.docmd-language-switcher');
      closeAllSwitchers(dropdown);
      dropdown.classList.toggle('open');
      langToggle.setAttribute('aria-expanded', dropdown.classList.contains('open'));
      positionDropdown(dropdown);
      return;
    }

    const projectToggle = e.target.closest('.project-switcher-toggle');
    if (projectToggle) {
      e.preventDefault();
      e.stopPropagation();
      const dropdown = projectToggle.closest('.docmd-project-switcher');
      closeAllSwitchers(dropdown);
      dropdown.classList.toggle('open');
      projectToggle.setAttribute('aria-expanded', dropdown.classList.contains('open'));
      positionDropdown(dropdown);
      return;
    }

    // Language Switcher Navigation (dynamic URL like version switching)
    const langLink = e.target.closest('.language-switcher-item');
    if (langLink) {
      if (window.location.protocol === 'file:') {
        return;
      }
      e.preventDefault();

      // Skip disabled locales (no content available)
      if (langLink.classList.contains('disabled') || langLink.getAttribute('aria-disabled') === 'true') {
        return;
      }

      var localeId = langLink.dataset.localeId;
      if (localeId) {
        try { localStorage.setItem('docmd-locale', localeId); } catch { /* storage unavailable */ }
      }

      // Compute target URL preserving current page path
      var base = (window.DOCMD_BASE || '/').replace(/\/$/, '') + '/';
      var currentLocale = window.DOCMD_LOCALE || '';
      var defaultLocale = window.DOCMD_DEFAULT_LOCALE || '';
      var currentPath = window.location.pathname;

      // Adjust base for local preview server / dev server if workspace base is missing
      if (base !== '/' && !currentPath.startsWith(base)) {
        const baseSegments = base.split('/').filter(Boolean);
        if (baseSegments.length === 1) {
          base = '/';
        } else {
          let suffix = '';
          for (let i = baseSegments.length - 1; i >= 0; i--) {
            const candidate = '/' + baseSegments.slice(i).join('/') + '/';
            if (currentPath.indexOf(candidate) !== -1) {
              suffix = candidate;
              break;
            }
          }
          if (suffix) {
            base = suffix;
          }
        }
      }

      // Strip base from current path
      if (base !== '/' && currentPath.startsWith(base)) {
        currentPath = currentPath.substring(base.length);
      } else if (currentPath.startsWith('/')) {
        currentPath = currentPath.substring(1);
      }

      // Strip current locale prefix from path (ensuring we handle the leading slash)
      var pathWithoutBase = currentPath;
      if (currentLocale && currentLocale !== defaultLocale) {
        var localePrefix = currentLocale + '/';
        if (pathWithoutBase.startsWith(localePrefix)) {
          pathWithoutBase = pathWithoutBase.substring(localePrefix.length);
        }
      }
      currentPath = pathWithoutBase;

      // Build new path with target locale prefix
      var targetLocPrefix = (localeId && localeId !== defaultLocale) ? localeId + '/' : '';
      var targetHref = base + targetLocPrefix + currentPath;

      // Optional manifest-based UX: if the build-time manifest is loaded AND
      // it knows about this specific page, redirect to the locale root when
      // the page isn't translated. This is only an optimisation — the target
      // page is still the canonical answer and the server will return 404 if
      // the page genuinely doesn't exist there.
      var manifest = window.DOCMD_LOCALE_PAGES;
      if (manifest && manifest[localeId] && Array.isArray(manifest[localeId]) && manifest[localeId].length > 0) {
        var lookupPath = '/' + currentPath.replace(/\/$/, '').replace(/\/index\.html$/, '');
        if (lookupPath === '/') lookupPath = '/';
        if (manifest[localeId].indexOf(lookupPath) === -1) {
          // Page is not translated — fall back to the locale root. For the
          // default locale the "locale root" IS the site root, so this
          // naturally sends the user to the homepage, which is the
          // expected behaviour when switching to the default.
          targetHref = base + targetLocPrefix;
        }
      }

      const finalHref = targetHref + window.location.hash;
      // Locale switches cross a shell boundary (translated sidebar, RTL dir, plugin UI strings),
      // so perform a clean direct navigation.
      window.location.href = finalHref;
      return;
    }

    // Table Expand Button
    const tableExpandBtn = e.target.closest('.table-expand-button');
    if (tableExpandBtn) {
      e.preventDefault();
      e.stopPropagation();
      openTableModal(tableExpandBtn);
      return;
    }

    // Image Lightbox (Universal Modal)
    const lightboxImg = e.target.closest('img.lightbox, .image-gallery img');
    if (lightboxImg) {
      e.preventDefault();
      const src = lightboxImg.getAttribute('src');
      let caption = lightboxImg.getAttribute('alt') || '';
      const figure = lightboxImg.closest('figure');
      if (figure) {
        const figcaption = figure.querySelector('figcaption');
        if (figcaption) {
          caption = figcaption.textContent.trim();
        }
      }
      const modalImg = document.createElement('img');
      modalImg.src = src;
      modalImg.alt = caption;
      window.docmd.modal.open({
        content: modalImg,
        icon: 'image',
        title: caption,
        type: 'image'
      });
      return;
    }

    // Copy Code Button
    const copyBtn = e.target.closest('.copy-code-button');
    if (copyBtn) {
      // Look for the associated <code> in the immediate .code-wrapper,
      // or in the nearest codeblock-shaped wrapper. Templates like
      // `summer` re-home the copy button into a title bar that lives
      // outside .code-wrapper (e.g. inside .docmd-code-block-wrapper
      // for ```lang "title"``` blocks) — fall back to that parent
      // wrapper's <pre><code> in that case.
      const code = copyBtn.closest('.code-wrapper')?.querySelector('code')
        || copyBtn.closest('.docmd-code-block-wrapper, .summer-cb, .summer-codeblock')?.querySelector('pre code');
      if (code) {
        navigator.clipboard.writeText(code.innerText).then(() => {
          copyBtn.classList.add('copied');
          // Update icon to checkmark
          copyBtn.innerHTML = ''; // Safe to clear
          const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          checkSvg.setAttribute('width', '16');
          checkSvg.setAttribute('height', '16');
          checkSvg.setAttribute('viewBox', '0 0 24 24');
          checkSvg.setAttribute('fill', 'none');
          checkSvg.setAttribute('stroke', 'currentColor');
          checkSvg.setAttribute('stroke-width', '2');
          checkSvg.setAttribute('stroke-linecap', 'round');
          checkSvg.setAttribute('stroke-linejoin', 'round');
          checkSvg.classList.add('lucide', 'lucide-check');
          const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
          polyline.setAttribute('points', '20 6 9 17 4 12');
          checkSvg.appendChild(polyline);
          copyBtn.appendChild(checkSvg);

          setTimeout(() => {
            copyBtn.classList.remove('copied');
            // Revert icon to copy
            copyBtn.innerHTML = ''; 
            copyBtn.appendChild(createCopySvg());
          }, 2000);
        });
      }
    }

    function parseFrontmatter(markdown) {
      const trimmed = markdown.trim();
      const meta = {};
      let body = trimmed;
      if (trimmed.startsWith('---')) {
        const nextSeparator = trimmed.indexOf('---', 3);
        if (nextSeparator !== -1) {
          const fmText = trimmed.substring(3, nextSeparator);
          body = trimmed.substring(nextSeparator + 3).trim();
          const lines = fmText.split('\n');
          for (const line of lines) {
            const colonIdx = line.indexOf(':');
            if (colonIdx !== -1) {
              const key = line.substring(0, colonIdx).trim();
              let val = line.substring(colonIdx + 1).trim();
              if (val.startsWith('"') && val.endsWith('"')) {
                val = val.substring(1, val.length - 1);
              } else if (val.startsWith("'") && val.endsWith("'")) {
                val = val.substring(1, val.length - 1);
              }
              meta[key] = val;
            }
          }
        }
      }
      return { meta, body };
    }

    // Copy Raw Markdown Button
    const rawCopyBtn = e.target.closest('.docmd-copy-raw-btn');
    if (rawCopyBtn) {
      const rawEl = document.getElementById('docmd-raw-markdown');
      if (rawEl) {
        const rawContent = decodeURIComponent(rawEl.getAttribute('data-content') || '');
        const { body } = parseFrontmatter(rawContent);
        navigator.clipboard.writeText(body).then(() => {
          const btnText = rawCopyBtn.querySelector('.docmd-btn-text, .docmd-btn-label');
          const originalText = btnText ? btnText.textContent : 'Copy Markdown';
          const copiedText = rawCopyBtn.getAttribute('data-copied') || 'Copied!';
          if (btnText) btnText.textContent = copiedText;
          rawCopyBtn.classList.add('copied');
          setTimeout(() => {
            if (btnText) btnText.textContent = originalText;
            rawCopyBtn.classList.remove('copied');
          }, 2000);
        });
      }
    }

    // Copy Context Button
    const contextCopyBtn = e.target.closest('.docmd-copy-context-btn');
    if (contextCopyBtn) {
      const rawEl = document.getElementById('docmd-raw-markdown');
      if (rawEl) {
        const rawContent = decodeURIComponent(rawEl.getAttribute('data-content') || '');
        const { meta, body } = parseFrontmatter(rawContent);
        const title = document.title || '';
        const descMeta = document.querySelector('meta[name="description"]');
        const desc = descMeta ? descMeta.getAttribute('content') || '' : '';
        
        let contextStr = `Source URL: ${window.location.href}\nTitle: ${title}\n`;
        if (desc) {
          contextStr += `Description: ${desc}\n`;
        }
        if (Object.keys(meta).length > 0) {
          contextStr += `\nMetadata:\n`;
          for (const [k, v] of Object.entries(meta)) {
            contextStr += `- ${k}: ${v}\n`;
          }
        }
        contextStr += `\n---\n\n${body}`;

        navigator.clipboard.writeText(contextStr).then(() => {
          const btnText = contextCopyBtn.querySelector('.docmd-btn-text, .docmd-btn-label');
          const originalText = btnText ? btnText.textContent : 'Copy Context';
          const copiedText = contextCopyBtn.getAttribute('data-copied') || 'Copied!';
          if (btnText) btnText.textContent = copiedText;
          contextCopyBtn.classList.add('copied');
          setTimeout(() => {
            if (btnText) btnText.textContent = originalText;
            contextCopyBtn.classList.remove('copied');
          }, 2000);
        });
      }
    }

    // Copy Page URL Button
    const copyUrlBtn = e.target.closest('.docmd-copy-url-btn');
    if (copyUrlBtn) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        const btnText = copyUrlBtn.querySelector('.docmd-btn-text, .docmd-btn-label');
        const originalText = btnText ? btnText.textContent : 'Copy Page URL';
        const copiedText = copyUrlBtn.getAttribute('data-copied') || 'Copied!';
        if (btnText) btnText.textContent = copiedText;
        copyUrlBtn.classList.add('copied');
        setTimeout(() => {
          if (btnText) btnText.textContent = originalText;
          copyUrlBtn.classList.remove('copied');
        }, 1800);
      });
      return;
    }

    // Helper for client-side file downloads (Export Markdown / Plain Text / JSON Context)
    function triggerClientDownload(filename, content, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    }

    function getExportSlug() {
      const segs = window.location.pathname.split('/').filter(Boolean);
      // The address bar percent-encodes non-ASCII letters
      let raw = segs[segs.length - 1] || document.title || 'document';
      try { raw = decodeURIComponent(raw); } catch { /* a bare % is kept as is */ }
      let slug = raw.replace(/\.html$/i, '').replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^-+/, '').toLowerCase();
      while (slug.endsWith('-')) slug = slug.slice(0, -1);
      return slug || 'document';
    }

    const exportMdBtn = e.target.closest('.docmd-export-md-btn');
    if (exportMdBtn) {
      const rawEl = document.getElementById('docmd-raw-markdown');
      const rawContent = rawEl ? decodeURIComponent(rawEl.getAttribute('data-content') || '') : '';
      const { body } = parseFrontmatter(rawContent);
      triggerClientDownload(getExportSlug() + '.md', body || (document.querySelector('.docmd-prose, .main-content')?.innerText || ''), 'text/markdown;charset=utf-8');
      exportMdBtn.closest('.docmd-action-pill')?.classList.remove('open');
      return;
    }

    const exportTxtBtn = e.target.closest('.docmd-export-txt-btn');
    if (exportTxtBtn) {
      const prose = document.querySelector('.docmd-prose, .main-content');
      const title = document.title || '';
      const textOut = `${title}\n${window.location.href}\n\n${prose ? prose.innerText.trim() : ''}\n`;
      triggerClientDownload(getExportSlug() + '.txt', textOut, 'text/plain;charset=utf-8');
      exportTxtBtn.closest('.docmd-action-pill')?.classList.remove('open');
      return;
    }

    const exportJsonBtn = e.target.closest('.docmd-export-json-btn');
    if (exportJsonBtn) {
      const rawEl = document.getElementById('docmd-raw-markdown');
      const rawContent = rawEl ? decodeURIComponent(rawEl.getAttribute('data-content') || '') : '';
      const { meta, body } = parseFrontmatter(rawContent);
      const descMeta = document.querySelector('meta[name="description"]');
      const payload = {
        url: window.location.href,
        title: document.title || '',
        description: descMeta ? descMeta.getAttribute('content') || '' : '',
        metadata: meta,
        markdown: body
      };
      triggerClientDownload(getExportSlug() + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      exportJsonBtn.closest('.docmd-action-pill')?.classList.remove('open');
      return;
    }

    // Open current docs page directly in AI agent chat providers
    const aiShareBtn = e.target.closest('.docmd-ai-share-btn');
    if (aiShareBtn) {
      const provider = aiShareBtn.getAttribute('data-ai-provider');
      const pageUrl = window.location.href;
      const pageTitle = document.title || 'this documentation page';
      const prompt = `Read ${pageUrl} (${pageTitle}) and help me understand and answer questions about it.`;
      const encoded = encodeURIComponent(prompt);
      const providerUrls = {
        chatgpt: `https://chatgpt.com/?q=${encoded}`,
        claude: `https://claude.ai/new?q=${encoded}`,
        gemini: `https://gemini.google.com/app?q=${encoded}`,
        grok: `https://x.com/i/grok?text=${encoded}`,
        cursor: `https://cursor.com/link/prompt?text=${encoded}`,
        copilot: `https://github.com/copilot?prompt=${encoded}`,
        perplexity: `https://www.perplexity.ai/search?q=${encoded}`,
        mistral: `https://chat.mistral.ai/chat?q=${encoded}`
      };
      const target = providerUrls[provider];
      if (target) {
        window.open(target, '_blank', 'noopener,noreferrer');
      }
      aiShareBtn.closest('.docmd-action-pill')?.classList.remove('open');
      return;
    }

    // Heading Anchor / Permalink copy-to-clipboard
    const headingAnchor = e.target.closest('.heading-anchor, .step-permalink, .changelog-permalink');
    if (headingAnchor) {
      e.preventDefault();
      const targetUrl = headingAnchor.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(targetUrl).then(() => {
          const originalHTML = headingAnchor.innerHTML;
          headingAnchor.classList.add('copied');
          // Swap icon to checkmark
          headingAnchor.innerHTML = '';
          const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          checkSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          checkSvg.setAttribute('width', '16');
          checkSvg.setAttribute('height', '16');
          checkSvg.setAttribute('viewBox', '0 0 24 24');
          checkSvg.setAttribute('fill', 'none');
          checkSvg.setAttribute('stroke', 'currentColor');
          checkSvg.setAttribute('stroke-width', '2');
          checkSvg.setAttribute('stroke-linecap', 'round');
          checkSvg.setAttribute('stroke-linejoin', 'round');
          checkSvg.classList.add('lucide', 'lucide-check');
          const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
          polyline.setAttribute('points', '20 6 9 17 4 12');
          checkSvg.appendChild(polyline);
          headingAnchor.appendChild(checkSvg);
          setTimeout(() => {
            headingAnchor.classList.remove('copied');
            headingAnchor.innerHTML = originalHTML;
          }, 2000);
        }).catch(() => { /* clipboard permission rejected */ });
      }
      // Also update the URL hash in the address bar
      history.pushState({}, '', targetUrl);
      const hash = headingAnchor.hash || (targetUrl.includes('#') ? '#' + targetUrl.split('#')[1] : '');
      if (hash) {
        const target = findTargetElement(hash);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      }
    }

    // Hero Slider
    const sliderBtn = e.target.closest('.hero-slider-btn, .hero-slider-dot');
    if (sliderBtn) {
      const hero = sliderBtn.closest('.docmd-hero.hero-slider');
      if (!hero) return;
      const track = hero.querySelector('.hero-slider-track');
      const slides = hero.querySelectorAll('.hero-slide');
      const dots = hero.querySelectorAll('.hero-slider-dot');
      if (!track || !slides.length) return;

      const slideWidth = slides[0].offsetWidth;
      const currentIndex = Math.round(track.scrollLeft / slideWidth);
      let targetIndex = currentIndex;

      if (sliderBtn.classList.contains('hero-slider-prev')) {
        targetIndex = (currentIndex - 1 + slides.length) % slides.length;
      } else if (sliderBtn.classList.contains('hero-slider-next')) {
        targetIndex = (currentIndex + 1) % slides.length;
      } else if (sliderBtn.classList.contains('hero-slider-dot')) {
        targetIndex = parseInt(sliderBtn.dataset.slide, 10);
      }

      track.scrollTo({ left: targetIndex * slideWidth, behavior: 'smooth' });
      dots.forEach((d, i) => d.classList.toggle('active', i === targetIndex));
    }

    // ::: blogs interactive tag filter & pagination (delegated, SPA-safe)
    const blogTagBtn = e.target.closest('.docmd-blogs-tag-btn');
    if (blogTagBtn) {
      const root = blogTagBtn.closest('.docmd-blogs');
      if (root) {
        const tag = blogTagBtn.getAttribute('data-blog-tag') || 'all';
        root.setAttribute('data-active-tag', tag);
        root.setAttribute('data-current-page', '1');
        root.querySelectorAll('.docmd-blogs-tag-btn').forEach(btn => {
          btn.classList.toggle('is-active', btn === blogTagBtn);
        });
        applyBlogsFilterAndPage(root);
      }
      return;
    }

    const blogPageBtn = e.target.closest('.docmd-blogs-page-btn');
    if (blogPageBtn && !blogPageBtn.disabled) {
      const root = blogPageBtn.closest('.docmd-blogs');
      if (root) {
        const cur = parseInt(root.getAttribute('data-current-page') || '1', 10) || 1;
        const dir = blogPageBtn.getAttribute('data-blog-nav');
        const target = dir === 'prev' ? cur - 1 : dir === 'next' ? cur + 1 : parseInt(blogPageBtn.getAttribute('data-blog-page') || '1', 10);
        root.setAttribute('data-current-page', String(Math.max(1, target)));
        applyBlogsFilterAndPage(root);
        root.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    // Merged topbar dropdown click toggle for touch/keyboard
    const topbarDropBtn = e.target.closest('.docmd-topbar-dropdown > .menubar-dropdown-toggle');
    if (topbarDropBtn) {
      e.preventDefault();
      e.stopPropagation();
      const wrap = topbarDropBtn.closest('.docmd-topbar-dropdown');
      const wasOpen = wrap.classList.contains('is-open');
      document.querySelectorAll('.docmd-topbar-dropdown.is-open').forEach(el => {
        el.classList.remove('is-open');
        const b = el.querySelector('.menubar-dropdown-toggle');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        wrap.classList.add('is-open');
        topbarDropBtn.setAttribute('aria-expanded', 'true');
      }
      return;
    }

    // Ask docmd Assistant (inside Ask AI dropdown — works everywhere when AI plugin is enabled)
    const askDocmdBtn = e.target.closest('[data-ai-open-assistant]');
    if (askDocmdBtn) {
      e.preventDefault();
      askDocmdBtn.closest('.docmd-action-pill')?.classList.remove('open');
      if (typeof window.docmdOpenAssistant === 'function') {
        window.docmdOpenAssistant();
      } else {
        window.dispatchEvent(new CustomEvent('docmd:open-ai'));
      }
      return;
    }

    // Article Share rail actions (copy link + social networks)
    const shareCopyBtn = e.target.closest('[data-share-copy]');
    if (shareCopyBtn) {
      const url = window.location.href;
      const flash = () => {
        const prev = shareCopyBtn.innerHTML;
        shareCopyBtn.classList.add('is-copied');
        shareCopyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        setTimeout(() => {
          shareCopyBtn.classList.remove('is-copied');
          shareCopyBtn.innerHTML = prev;
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(flash).catch(flash);
      } else {
        flash();
      }
      return;
    }

    const shareNetBtn = e.target.closest('[data-share-network]');
    if (shareNetBtn) {
      const net = shareNetBtn.getAttribute('data-share-network');
      const url = encodeURIComponent(window.location.href);
      const title = encodeURIComponent(document.querySelector('.docmd-article-title, h1')?.textContent?.trim() || document.title);
      const targets = {
        x: `https://x.com/intent/tweet?text=${title}&url=${url}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
        reddit: `https://www.reddit.com/submit?url=${url}&title=${title}`,
        hn: `https://news.ycombinator.com/submitlink?u=${url}&t=${title}`,
        email: `mailto:?subject=${title}&body=${title}%0A%0A${url}`
      };
      const dest = targets[net];
      if (dest) {
        if (net === 'email') window.location.href = dest;
        else window.open(dest, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (!e.target.closest('.docmd-topbar-dropdown')) {
      document.querySelectorAll('.docmd-topbar-dropdown.is-open').forEach(el => {
        el.classList.remove('is-open');
        const b = el.querySelector('.menubar-dropdown-toggle');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    }

  });

  function applyBlogsFilterAndPage(root) {
    const items = Array.from(root.querySelectorAll('[data-blog-item]'));
    const activeTag = (root.getAttribute('data-active-tag') || 'all').toLowerCase();
    const limit = parseInt(root.getAttribute('data-blog-limit') || '6', 10);
    const matched = items.filter(el => {
      if (activeTag === 'all') return true;
      const tags = (el.getAttribute('data-blog-tags') || '').split(',').map(s => s.trim()).filter(Boolean);
      return tags.includes(activeTag);
    });
    const totalPages = limit > 0 ? Math.max(1, Math.ceil(matched.length / limit)) : 1;
    let curPage = parseInt(root.getAttribute('data-current-page') || '1', 10) || 1;
    if (curPage > totalPages) curPage = totalPages;
    if (curPage < 1) curPage = 1;
    root.setAttribute('data-current-page', String(curPage));

    const start = limit > 0 ? (curPage - 1) * limit : 0;
    const end = limit > 0 ? start + limit : matched.length;
    const visibleSet = new Set(matched.slice(start, end));
    items.forEach(el => { el.hidden = !visibleSet.has(el); });

    const nav = root.querySelector('.docmd-blogs-pagination');
    if (nav) {
      nav.hidden = totalPages <= 1;
      const prevBtn = nav.querySelector('[data-blog-nav="prev"]');
      const nextBtn = nav.querySelector('[data-blog-nav="next"]');
      if (prevBtn) prevBtn.disabled = curPage <= 1;
      if (nextBtn) nextBtn.disabled = curPage >= totalPages;
      const pagesWrap = nav.querySelector('.docmd-blogs-pages');
      if (pagesWrap) {
        // audit-ignore: integer page indices only
        pagesWrap.innerHTML = Array.from({ length: totalPages }, (_, i) =>
          `<button type="button" class="docmd-blogs-page-btn${i + 1 === curPage ? ' is-active' : ''}" data-blog-page="${i + 1}">${i + 1}</button>`
        ).join('');
      }
    }
  }

  function createCopySvg() {
    const copySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    copySvg.setAttribute('width', '16');
    copySvg.setAttribute('height', '16');
    copySvg.setAttribute('viewBox', '0 0 24 24');
    copySvg.setAttribute('fill', 'none');
    copySvg.setAttribute('stroke', 'currentColor');
    copySvg.setAttribute('stroke-width', '2');
    copySvg.setAttribute('stroke-linecap', 'round');
    copySvg.setAttribute('stroke-linejoin', 'round');
    copySvg.classList.add('lucide', 'lucide-copy');
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', '14');
    rect.setAttribute('height', '14');
    rect.setAttribute('x', '8');
    rect.setAttribute('y', '8');
    rect.setAttribute('rx', '2');
    rect.setAttribute('ry', '2');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2');
    copySvg.appendChild(rect);
    copySvg.appendChild(path);
    return copySvg;
  }

  // 2. COMPONENT INITIALIZERS
  function injectCopyButtons() {
    if (document.body.dataset.copyCodeEnabled !== 'true') return;

    document.querySelectorAll('pre').forEach(preElement => {
      const outerWrapper = preElement.closest('.docmd-code-block-wrapper');
      if (outerWrapper && outerWrapper.querySelector(':scope > .copy-code-button, :scope > .docmd-code-block-header > .copy-code-button')) return;

      // Choose a host that gives the absolutely-positioned button a
      // sensible anchor. The CSS positions the button at top: .85rem;
      // right: .5rem of its containing positioned element.
      //
      // Titled case (```lang "title"```): the <pre> sits inside a
      // .docmd-code-block-wrapper that also contains a header strip.
      // Anchoring the button to the wrapper would land it on top of
      // the header — wrong place. Anchor to the header instead: the
      // header is `display: flex` with the title on the left, and a
      // button appended to it lands cleanly on the right.
      //
      // Untitled case: the <pre> has no positioned ancestor. Wrap
      // it in a `.code-wrapper` that we then position:relative so
      // the button anchors inside the code area.
      let host = null;
      if (outerWrapper) {
        const header = outerWrapper.querySelector(':scope > .docmd-code-block-header');
        if (header) {
          header.classList.add('has-copy-button');
          host = header;
        }
      }
      if (!host) {
        const wrapper = document.createElement('div');
        wrapper.className = 'code-wrapper';
        wrapper.style.position = 'relative';
        preElement.parentNode.insertBefore(wrapper, preElement);
        wrapper.appendChild(preElement);
        host = wrapper;
      }
      if (host.querySelector(':scope > .copy-code-button')) return;

      const copyButton = document.createElement('button');
      copyButton.className = 'copy-code-button';
      copyButton.appendChild(createCopySvg());
      copyButton.title = "Copy code";
      host.appendChild(copyButton);
    });
  }

  // -------------------------------------------------------------------------
  // Universal Modal System (window.docmd.modal)
  // Reusable native <dialog> architecture for tables, images, and plugins.
  // -------------------------------------------------------------------------
  window.docmd = window.docmd || {};

  let globalModalDialog = null;

  const MODAL_ICONS = {
    table: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18"></path><rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M3 9h18"></path><path d="M3 15h18"></path></svg>',
    image: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path></svg>',
    code: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>'
  };

  function ensureUniversalModal() {
    if (globalModalDialog && document.body.contains(globalModalDialog)) {
      return globalModalDialog;
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'docmd-modal';
    dialog.setAttribute('aria-modal', 'true');
    // audit-ignore: static modal shell markup (no dynamic interpolation)
    dialog.innerHTML = [
      '<div class="docmd-modal-header">',
      '  <div class="docmd-modal-title">',
      '    <span class="docmd-modal-icon" aria-hidden="true"></span>',
      '    <span class="docmd-modal-title-text"></span>',
      '  </div>',
      '  <div class="docmd-modal-actions">',
      '    <kbd class="docmd-modal-esc" aria-hidden="true">ESC</kbd>',
      '    <button type="button" class="docmd-modal-close" aria-label="Close">',
      '      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
      '    </button>',
      '  </div>',
      '</div>',
      '<div class="docmd-modal-body" tabindex="0"></div>'
    ].join('\n');

    // Light-dismiss on click outside the dialog box (Modern Web Guidance)
    const isOutside = (ev, d) => {
      const r = d.getBoundingClientRect();
      return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (ev) => {
      pressedOutside = isOutside(ev, dialog);
    });
    dialog.addEventListener('pointerup', (ev) => {
      if (pressedOutside && isOutside(ev, dialog)) {
        dialog.close();
      }
    });

    dialog.querySelector('.docmd-modal-close').addEventListener('click', () => {
      dialog.close();
    });

    document.body.appendChild(dialog);
    globalModalDialog = dialog;
    return dialog;
  }

  window.docmd.modal = {
    open({ content, icon, title = '', type = 'generic' } = {}) {
      const dialog = ensureUniversalModal();
      dialog.setAttribute('data-modal-type', type);

      const iconEl = dialog.querySelector('.docmd-modal-icon');
      const titleTextEl = dialog.querySelector('.docmd-modal-title-text');
      const bodyEl = dialog.querySelector('.docmd-modal-body');

      const iconSvg = typeof icon === 'string' && MODAL_ICONS[icon] ? MODAL_ICONS[icon] : '';
      // audit-ignore: strictly allowlisted from static MODAL_ICONS map
      iconEl.innerHTML = iconSvg;
      iconEl.style.display = iconSvg ? 'inline-flex' : 'none';

      titleTextEl.textContent = title ? title.trim() : '';

      bodyEl.innerHTML = '';
      if (typeof content === 'string') {
        // audit-ignore: internal DocmdModal caller supplies trusted rendered HTML or DOM node
        bodyEl.innerHTML = content;
      } else if (content && content.nodeType) {
        bodyEl.appendChild(content);
      }

      dialog.showModal();
      bodyEl.scrollTop = 0;
      bodyEl.scrollLeft = 0;
    },
    close() {
      if (globalModalDialog && globalModalDialog.open) {
        globalModalDialog.close();
      }
    },
    isOpen() {
      return !!(globalModalDialog && globalModalDialog.open);
    }
  };

  function openTableModal(triggerBtn) {
    const container = triggerBtn.closest('.docmd-table-container') || triggerBtn.closest('.table-wrapper');
    if (!container) return;
    const table = container.querySelector('table');
    if (!table) return;

    let title = '';
    const caption = table.querySelector('caption');
    if (caption && caption.textContent.trim()) {
      title = caption.textContent.trim();
    } else {
      let prev = container.previousElementSibling;
      while (prev) {
        if (/^H[1-6]$/i.test(prev.tagName)) {
          const clone = prev.cloneNode(true);
          clone.querySelectorAll('.heading-anchor, svg, button, .threads-btn').forEach(el => el.remove());
          title = clone.textContent.trim();
          break;
        }
        prev = prev.previousElementSibling;
      }
    }

    const clonedTable = table.cloneNode(true);
    clonedTable.querySelectorAll('.table-expand-button').forEach(el => el.remove());

    window.docmd.modal.open({
      content: clonedTable,
      icon: 'table',
      title: title,
      type: 'table'
    });
  }

  function initializeTableExpand() {
    document.querySelectorAll('.table-wrapper').forEach(wrapper => {
      const parent = wrapper.parentElement;
      if (parent && parent.classList.contains('docmd-table-container')) return;
      const table = wrapper.querySelector('table');
      if (!table) return;

      const container = document.createElement('div');
      container.className = 'docmd-table-container';
      wrapper.parentNode.insertBefore(container, wrapper);
      container.appendChild(wrapper);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'table-expand-button';
      btn.setAttribute('aria-label', 'Expand');
      btn.title = 'Expand';
      btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>';
      container.appendChild(btn);
    });
  }

  function initializeImageLightbox() {
    document.querySelectorAll('img.lightbox, .image-gallery img').forEach(img => {
      img.style.cursor = 'zoom-in';
    });
  }

  function initializeHeroSliders() {
    document.querySelectorAll('.docmd-hero.hero-slider').forEach(hero => {
      const track = hero.querySelector('.hero-slider-track');
      const dots = hero.querySelectorAll('.hero-slider-dot');
      if (!track || !dots.length) return;

      // Sync dots on scroll (handles touch/swipe)
      track.addEventListener('scroll', () => {
        const slides = hero.querySelectorAll('.hero-slide');
        if (!slides.length) return;
        const idx = Math.round(track.scrollLeft / slides[0].offsetWidth);
        dots.forEach((d, i) => d.classList.toggle('active', i === idx));
      }, { passive: true });
    });
  }

  let scrollObserver = null;
  let lastActiveId = null;
  let scrollTimeout = null;
  
  function initializeScrollSpy() {
    if (scrollObserver) scrollObserver.disconnect();
    const tocLinks = document.querySelectorAll('.toc-link');
    const headings = document.querySelectorAll('.main-content h1, .main-content h2, .main-content h3, .main-content h4');
    const tocContainer = document.querySelector('.toc-sidebar');

    if (tocLinks.length === 0 || headings.length === 0) return;

    scrollObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = entry.target.getAttribute('id');
          
          // Skip if this is already the active item
          if (id === lastActiveId) return;
          lastActiveId = id;
          
          tocLinks.forEach(link => link.classList.remove('active'));
          const activeLink = document.querySelector(`.toc-link[href="#${id}"]`);

          if (activeLink) {
            activeLink.classList.add('active');
            if (tocContainer) {
              // Debounce scroll to prevent jittery behavior
              if (scrollTimeout) clearTimeout(scrollTimeout);
              scrollTimeout = setTimeout(() => {
                const linkRect = activeLink.getBoundingClientRect();
                const containerRect = tocContainer.getBoundingClientRect();
                const scrollTop = activeLink.offsetTop - (containerRect.height / 2) + (linkRect.height / 2);
                tocContainer.scrollTo({ top: Math.max(0, scrollTop), behavior: 'smooth' });
              }, 100);
            }
          }
        }
      });
    }, { rootMargin: '-15% 0px -80% 0px', threshold: 0 });

    headings.forEach(h => scrollObserver.observe(h));
  }

  function updateTocClass() {
    const hasToc = document.querySelector('.toc-link, .summer-toc__link') !== null;
    if (hasToc) {
      document.body.classList.remove('no-toc');
    } else {
      document.body.classList.add('no-toc');
    }
  }


  function executeScripts(container) {
    container.querySelectorAll('script').forEach(oldScript => {
      const newScript = document.createElement('script');
      Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
      newScript.text = oldScript.innerHTML;
      oldScript.parentNode.replaceChild(newScript, oldScript);
    });
  }

  // 3. TARGETED SPA ROUTER
  function initializeSPA() {
    if (location.protocol === 'file:') return;
    if (document.body.dataset.spaEnabled !== 'true') return;

    // Convert all initial relative assets in head to absolute URLs to prevent
    // dynamic base resolution issues during SPA pushState / popstate updates.
    // Use the DOM `href` property (already resolved against any <base href>) —
    // NOT getAttribute('href') which returns the raw unresolved string and
    // would re-resolve against window.location.href, dropping the deploy path
    // for nested pages (e.g. /beta-test/guide/ → strips /beta-test/ prefix).
    const assetSelectors = 'link[rel="stylesheet"], link[rel="icon"], link[rel="shortcut icon"]';
    document.querySelectorAll(assetSelectors).forEach(asset => {
      const resolved = asset.href;
      if (resolved && resolved !== asset.getAttribute('href')) {
        asset.setAttribute('href', resolved);
      }
    });
    const loadedScripts = new Set();
    // Same for body scripts, or the SPA script sync re-adds and re-runs them when the page depth changes.
    document.querySelectorAll('script[src]').forEach(script => {
      const resolved = script.src;
      if (resolved) {
        loadedScripts.add(resolved);
        if (resolved !== script.getAttribute('src')) {
          script.setAttribute('src', resolved);
        }
      }
    });

    let currentPath = window.location.pathname;
    let navSeq = 0;
    const pageCache = new Map();
    const MAX_PAGE_CACHE = 50;
    let prefetchTimer = null;

    function setPageCache(key, value) {
      if (pageCache.has(key)) pageCache.delete(key);
      if (pageCache.size >= MAX_PAGE_CACHE) {
        const oldestKey = pageCache.keys().next().value;
        if (oldestKey !== undefined) pageCache.delete(oldestKey);
      }
      pageCache.set(key, value);
    }

    // Seed initial landing page into pageCache once at boot so navigating away
    // and returning to the starting page serves from memory with 0 network calls.
    try {
      const initialKey = window.location.origin + window.location.pathname + window.location.search;
      const snap = document.documentElement.cloneNode(true);
      snap.querySelectorAll('#docmd-ai-plugin-root, #docmd-ai-bar-wrap, #docmd-search-modal, .docmd-kbd-modal, .docmd-lightbox-overlay').forEach(el => el.remove());
      setPageCache(initialKey, Promise.resolve({
        html: '<!DOCTYPE html>' + snap.outerHTML,
        finalUrl: initialKey
      }));
    } catch { /* non-fatal */ }

    const SPA_LINK_SELECTOR = '.sidebar-nav a, .summer-sidebar a, .docmd-article-rail a, .docmd-topbar-menu a, .docmd-topbar-right-links a, .docmd-mobile-menubar a, a.docmd-brand-title, .page-navigation a, .summer-pagenav a, .page-footer a, .summer-footer a, .footer-complete a, .main-content a, .summer-content a';

    /**
     * Compute the canonical SPA shell scope for a live or parsed Document.
     * Prefers the build-emitted `<meta name="docmd-spa-scope">` token, falling
     * back to structural inspection for older builds so cross-project,
     * cross-template, cross-version, and cross-locale boundaries are ALWAYS
     * detected with zero per-link hardcoding.
     */
    function getSpaScope(docRef) {
      if (!docRef) return '';
      const meta = docRef.querySelector('meta[name="docmd-spa-scope"]');
      if (meta) {
        const val = meta.getAttribute('content');
        if (val) return val;
      }
      // Structural fallback when meta tag is absent (older builds / custom HTML)
      let base = '';
      let tpl = '';
      const inlineScripts = docRef.head ? docRef.head.querySelectorAll('script:not([src])') : [];
      for (const s of inlineScripts) {
        const txt = s.textContent || '';
        if (!base) {
          const m = txt.match(/DOCMD_(?:SITE_ROOT|BASE)\s*=\s*["']([^"']*)["']/);
          if (m) base = m[1];
        }
        if (!tpl) {
          const m = txt.match(/DOCMD_TEMPLATE\s*=\s*["']([^"']*)["']/);
          if (m) tpl = m[1];
        }
      }
      const shell = tpl || (docRef.querySelector('.summer-content') ? 'summer' : (docRef.querySelector('.content-layout') ? 'default' : 'unknown'));
      const lang = (docRef.documentElement && docRef.documentElement.getAttribute('lang')) || '';
      const dir = (docRef.documentElement && docRef.documentElement.getAttribute('dir')) || 'ltr';
      return `${base}|${shell}|${lang}:${dir}`;
    }

    function getCurrentSiteRoot() {
      const raw = window.DOCMD_SITE_ROOT || window.DOCMD_BASE || '/';
      if (!raw || raw === '.' || raw === './') return '/';
      let norm = raw.startsWith('/') ? raw : '/' + raw;
      if (!norm.endsWith('/')) norm += '/';
      return norm;
    }

    function isSpaNavigable(url) {
      if (!url) return false;
      if (url.origin !== location.origin) return false;
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;

      // Zero-fetch fast path: when leaving a non-root sub-project (e.g. /lite-hl/ -> /),
      // bypass SPA immediately without wasting a fetch.
      const siteRoot = getCurrentSiteRoot();
      if (siteRoot !== '/' && !url.pathname.startsWith(siteRoot) && (url.pathname + '/') !== siteRoot) {
        return false;
      }

      // Bypass static non-HTML assets (e.g. .txt, .pdf, .json, .zip, .png, etc.)
      const lastSegment = url.pathname.split('/').filter(Boolean).pop() || '';
      const dotIndex = lastSegment.lastIndexOf('.');
      if (dotIndex > 0) {
        const ext = lastSegment.slice(dotIndex + 1).toLowerCase();
        if (ext !== 'html' && ext !== 'htm') {
          return false;
        }
      }
      return true;
    }

    // Intent-based Hover Prefetching
    document.addEventListener('mouseover', (e) => {
      const link = e.target.closest(SPA_LINK_SELECTOR);
      if (!link) return;
      const rawTarget = (link.getAttribute('target') || link.target || '').replace(/^["']|["']$/g, '');
      const rel = link.getAttribute('rel') || '';
      if (rawTarget === '_blank' || rel.includes('noopener') || rel.includes('external') || link.hasAttribute('download') || link.hasAttribute('data-spa-ignore')) return;

      let parsedUrl;
      try { parsedUrl = new URL(link.href); } catch { return; }
      if (!isSpaNavigable(parsedUrl)) return;
      const prefetchFetchUrl = parsedUrl.origin + parsedUrl.pathname + parsedUrl.search;
      if (pageCache.has(prefetchFetchUrl)) return;

      // Wait 65ms to ensure the user actually intends to click
      clearTimeout(prefetchTimer);
      prefetchTimer = setTimeout(() => {
        if (pageCache.has(prefetchFetchUrl)) return;
        const promise = fetch(prefetchFetchUrl).then(async (res) => {
          if (!res.ok) throw new Error('Prefetch failed');
          const html = await res.text();
          const result = { html, finalUrl: res.url };
          const finalKey = res.url ? res.url.split('#')[0] : prefetchFetchUrl;
          setPageCache(prefetchFetchUrl, Promise.resolve(result));
          if (finalKey && finalKey !== prefetchFetchUrl) {
            setPageCache(finalKey, Promise.resolve(result));
          }
          return result;
        }).catch((err) => {
          pageCache.delete(prefetchFetchUrl);
          throw err;
        });
        // Prevent unhandled rejection noise when a hover prefetch fails in the background
        promise.catch(() => {});
        setPageCache(prefetchFetchUrl, promise);
      }, 65);
    });

    // Cancel prefetch if the mouse leaves before the 65ms "intent" delay
    document.addEventListener('mouseout', () => clearTimeout(prefetchTimer));

    document.addEventListener('click', async (e) => {
      // Preserve native browser behavior for modified/non-primary clicks (Cmd/Ctrl/Shift/middle-click)
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target.closest('.collapse-icon-wrapper')) return;

      if (e.target.closest('[data-spa-ignore], .language-switcher-item, .version-dropdown-item')) return;

      const link = e.target.closest(SPA_LINK_SELECTOR);
      if (!link) return;
      const rawTarget = (link.getAttribute('target') || link.target || '').replace(/^["']|["']$/g, '');
      const rel = link.getAttribute('rel') || '';
      if (rawTarget === '_blank' || rel.includes('noopener') || rel.includes('external') || link.hasAttribute('download') || link.hasAttribute('data-spa-ignore')) return;

      // Real <a class="nav-group"> links navigate normally via SPA. The
      // toggle handler above only prevents default for dummy <span>s and
      // chevron clicks, so this branch is safe to fall through.

      let url;
      try { url = new URL(link.href); } catch { return; }
      if (!isSpaNavigable(url)) return;

      // Same-page hash navigation: scroll to the target element smoothly
      // without a full SPA fetch. The browser's native behaviour doesn't
      // fire reliably after a previous pushState, so we handle it manually.
      if (url.pathname === window.location.pathname && url.hash) {
        e.preventDefault();
        history.pushState({}, '', url.href);
        const target = findTargetElement(url.hash);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      e.preventDefault();
      await navigateTo(url.href);
    });

    window.addEventListener('popstate', () => {
      // Same-page hash change via browser back/forward
      if (window.location.pathname === currentPath) {
        const hash = window.location.hash;
        if (hash) {
          const target = findTargetElement(hash);
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        }
        return;
      }
      navigateTo(window.location.href, false);
    });

    async function navigateTo(url, pushHistory = true) {
      const myToken = ++navSeq;
      try {
        // Separate hash from the fetch URL - servers don't receive fragments,
        // and res.url (finalUrl) will never contain the hash. We preserve it
        // manually so pushState and the scroll both use the correct value.
        const parsedUrl = new URL(url);
        const requestedHash = parsedUrl.hash; // e.g. "#configuration"
        const fetchUrl = parsedUrl.origin + parsedUrl.pathname + parsedUrl.search;

        let data;
        if (pageCache.has(fetchUrl)) {
          try {
            data = await pageCache.get(fetchUrl);
            if (!data || typeof data.html !== 'string') {
              pageCache.delete(fetchUrl);
              data = null;
            }
          } catch {
            pageCache.delete(fetchUrl);
            data = null;
          }
        }
        if (!data) {
          const res = await fetch(fetchUrl);
          if (!res.ok) throw new Error('Fetch failed');
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (contentType && !contentType.includes('text/html')) {
            window.location.assign(url);
            return;
          }
          data = { html: await res.text(), finalUrl: res.url };
          const resolvedPromise = Promise.resolve(data);
          setPageCache(fetchUrl, resolvedPromise);
          const finalKey = res.url ? res.url.split('#')[0] : '';
          if (finalKey && finalKey !== fetchUrl) {
            setPageCache(finalKey, resolvedPromise);
          }
        }

        // Abort cleanly if a newer navigation superseded this one while fetching
        if (myToken !== navSeq) return;

        const finalUrl = data.finalUrl + requestedHash;
        const html = data.html;

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        // If target page is not SPA-compatible, lacks docmd content, or crosses a
        // project/template/version/locale/shell boundary, hand off cleanly BEFORE
        // pushState or any CSS/DOM mutation so assets and scripts never desync.
        const hasDocmdContent = !!doc.querySelector('.main-content, .summer-content, .content-layout');
        const currentScope = getSpaScope(document);
        const targetScope = getSpaScope(doc);
        if (!hasDocmdContent || doc.body?.dataset.spaEnabled === 'false' || currentScope !== targetScope) {
          if (pushHistory) {
            window.location.assign(finalUrl);
          } else {
            window.location.reload();
          }
          return;
        }

        if (pushHistory) history.pushState({}, '', finalUrl);
        currentPath = new URL(finalUrl).pathname;
        document.title = doc.title;

        // Sync page-level <meta name="description"> and <link rel="canonical">
        const newDesc = doc.head.querySelector('meta[name="description"]');
        const oldDesc = document.head.querySelector('meta[name="description"]');
        if (newDesc && oldDesc) {
          oldDesc.setAttribute('content', newDesc.getAttribute('content') || '');
        }
        const newCanonical = doc.head.querySelector('link[rel="canonical"]');
        const oldCanonical = document.head.querySelector('link[rel="canonical"]');
        if (newCanonical && oldCanonical) {
          oldCanonical.setAttribute('href', newCanonical.getAttribute('href') || '');
        }

        // Sync head inline scripts to update DOCMD_ROOT, DOCMD_BASE, etc. without eval/new Function (CSP compliant)
        const inlineScripts = doc.head.querySelectorAll('script:not([src])');
        inlineScripts.forEach(script => {
          const text = script.textContent || '';
          if (!text.includes('DOCMD_')) return;

          // Parse root variable if present: var root = "...";
          let parsedRoot = null;
          const rootMatch = text.match(/var\s+root\s*=\s*["']([^"']*)["']/);
          if (rootMatch) {
            parsedRoot = rootMatch[1];
            if (parsedRoot && !parsedRoot.endsWith('/')) parsedRoot += '/';
            if (parsedRoot === '') parsedRoot = './';
          }

          // Match JSON objects e.g. window.DOCMD_I18N = { ... };
          const jsonMatches = text.matchAll(/(?:window\.)?(DOCMD_[A-Z0-9_]+)\s*=\s*(\{[\s\S]*?\})\s*;/g);
          for (const m of jsonMatches) {
            try { window[m[1]] = JSON.parse(m[2]); } catch (_) { /* ignore */ }
          }

          // Match string assignments: window.DOCMD_VAR = "..." || './'; or '...' or root;
          const strMatches = text.matchAll(/(?:window\.)?(DOCMD_[A-Z0-9_]+)\s*=\s*(?:["']([^"']*)["'](?:\s*\|\|\s*["']([^"']*)["'])?|([a-zA-Z0-9_]+))\s*;/g);
          for (const m of strMatches) {
            const varName = m[1];
            if (varName in window && window[varName] && typeof window[varName] === 'object') continue;
            let val = m[2];
            if (val === undefined && m[4] === 'root' && parsedRoot !== null) {
              val = parsedRoot;
            } else if (val === '' && m[3] !== undefined) {
              val = m[3];
            }
            if (val !== undefined) {
              window[varName] = val;
            }
          }
        });

        // Also sync #docmd-locale-pages if present in target doc
        const localeScript = doc.getElementById('docmd-locale-pages');
        if (localeScript && localeScript.textContent) {
          try {
            window.DOCMD_LOCALE_PAGES = JSON.parse(localeScript.textContent);
            let curLocaleEl = document.getElementById('docmd-locale-pages');
            if (!curLocaleEl) {
              curLocaleEl = document.createElement('script');
              curLocaleEl.id = 'docmd-locale-pages';
              curLocaleEl.type = 'application/json';
              document.head.appendChild(curLocaleEl);
            }
            curLocaleEl.textContent = localeScript.textContent;
          } catch (_) { /* ignore */ }
        }

        // Re-resolve and apply theme ONLY when it actually changed so we never
        // trigger redundant full-DOM CSS invalidation or Mermaid theme observers.
        const localValue = localStorage.getItem('docmd-theme');
        const configValue = window.DOCMD_APPEARANCE || 'light';
        let theme = (localValue === 'light' || localValue === 'dark') ? localValue : configValue;
        if (theme === 'system') {
          theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        if (document.documentElement.getAttribute('data-theme') !== theme) {
          document.documentElement.setAttribute('data-theme', theme);
        }
        if (document.body.getAttribute('data-theme') !== theme) {
          document.body.setAttribute('data-theme', theme);
        }

        const lightLink = document.getElementById('hljs-light');
        const darkLink = document.getElementById('hljs-dark');
        if (lightLink && darkLink) {
          const wantLightDisabled = theme === 'dark';
          const wantDarkDisabled = theme === 'light';
          if (lightLink.disabled !== wantLightDisabled) lightLink.disabled = wantLightDisabled;
          if (darkLink.disabled !== wantDarkDisabled) darkLink.disabled = wantDarkDisabled;
        }

        // Sync Search Modal Attributes to preserve DOM event listeners but sync settings/locale strings
        const oldModal = document.getElementById('docmd-search-modal');
        const newModal = doc.getElementById('docmd-search-modal');
        if (oldModal && newModal) {
          Array.from(newModal.attributes).forEach(attr => {
            oldModal.setAttribute(attr.name, attr.value);
          });
        }

        // Sync Assets (CSS/Icons). The new page's <base href> already
        // resolved each new asset's URL when the browser parsed the fetched
        // HTML, so `newAsset.href` is already an absolute URL we can clone
        // verbatim. Re-resolving against finalUrl would strip the deploy
        // base path on nested pages.
        const assetSelectors = 'link[rel="stylesheet"], link[rel="icon"], link[rel="shortcut icon"]';
        const newAssets = Array.from(doc.head.querySelectorAll(assetSelectors));

        // Resolve absolute URLs for all new assets
        const newAssetHrefs = new Set();
        newAssets.forEach(newAsset => {
          const rawHref = newAsset.getAttribute('href');
          const newHref = rawHref ? new URL(rawHref, data.finalUrl).href : newAsset.href;
          newAssetHrefs.add(newHref);
        });

        // Keep already-loaded same-origin plugin stylesheets (e.g. docmd-openapi.css)
        // cached in <head> within the same SPA scope so revisiting plugin pages is
        // 0ms instant with zero stylesheet teardown/re-parse churn.
        const obsoleteAssets = Array.from(document.head.querySelectorAll(assetSelectors)).filter(oldAsset => {
          if (newAssetHrefs.has(oldAsset.href)) return false;
          if (oldAsset.getAttribute('rel') === 'stylesheet') {
            try {
              const u = new URL(oldAsset.href);
              if (u.origin === location.origin) return false;
            } catch { /* ignore */ }
          }
          return true;
        });

        // Add new assets that are not already present first
        const pendingStylesheets = [];
        newAssets.forEach((newAsset) => {
          const rawHref = newAsset.getAttribute('href');
          const newHref = rawHref ? new URL(rawHref, data.finalUrl).href : newAsset.href;
          const alreadyPresent = Array.from(document.head.querySelectorAll(assetSelectors)).some(oldAsset => {
            return oldAsset.href === newHref;
          });

          if (!alreadyPresent) {
            const cloned = newAsset.cloneNode(true);
            cloned.setAttribute('href', newHref);
            if (cloned.getAttribute('rel') === 'stylesheet' && !cloned.disabled) {
              pendingStylesheets.push(new Promise((resolve) => {
                cloned.addEventListener('load', resolve, { once: true });
                cloned.addEventListener('error', resolve, { once: true });
                setTimeout(resolve, 150);
              }));
            }
            document.head.appendChild(cloned);
          }
        });

        const removeObsolete = () => {
          obsoleteAssets.forEach(oldAsset => oldAsset.remove());
          // Re-apply hljs light/dark state after new stylesheets are attached
          const curLight = document.getElementById('hljs-light');
          const curDark = document.getElementById('hljs-dark');
          if (curLight && curDark) {
            curLight.disabled = theme === 'dark';
            curDark.disabled = theme === 'light';
          }
        };
        // Wait for any newly added stylesheets BEFORE running the visual transition
        if (pendingStylesheets.length > 0) {
          await Promise.all(pendingStylesheets);
          if (myToken !== navSeq) return;
        }

        // Collect any newly required body scripts to mount AFTER commitDomSwap()
        // so plugin scripts (Mermaid, OpenAPI, Playground) always boot against
        // the freshly mounted target DOM with zero race condition.
        const scriptsToMount = [];
        Array.from(doc.querySelectorAll('body > script[src]')).forEach(newScript => {
          const src = newScript.getAttribute('src');
          if (!src) return;
          const newSrc = new URL(src, data.finalUrl).href;
          if (loadedScripts.has(newSrc)) return;
          scriptsToMount.push({ el: newScript, src: newSrc });
        });

        const commitDomSwap = () => {
          removeObsolete();

          // Sync Root Attributes (Theme, Classes) ONLY when values actually differ,
          // avoiding full-document CSS style invalidation mid-View-Transition.
          const preservedHtmlClasses = ['docmd-spa-transitioning', 'docmd-theme-transitioning', 'docmd-theme-fading'].filter(c => document.documentElement.classList.contains(c));
          const preservedBodyClasses = ['sidebar-collapsed', 'focus-mode'].filter(c => document.body.classList.contains(c));
          const nextHtmlClass = [doc.documentElement.className, ...preservedHtmlClasses].filter(Boolean).join(' ').trim();
          if (document.documentElement.className.trim() !== nextHtmlClass) {
            document.documentElement.className = nextHtmlClass;
          }
          const nextBodyClass = [doc.body.className, ...preservedBodyClasses].filter(Boolean).join(' ').trim();
          if (document.body.className.trim() !== nextBodyClass) {
            document.body.className = nextBodyClass;
          }

          const newHtmlAttrNames = new Set(Array.from(doc.documentElement.attributes).map(a => a.name));
          Array.from(document.documentElement.attributes).forEach(attr => {
            if (attr.name !== 'class' && attr.name !== 'data-theme' && !newHtmlAttrNames.has(attr.name)) {
              document.documentElement.removeAttribute(attr.name);
            }
          });
          Array.from(doc.documentElement.attributes).forEach(attr => {
            if (attr.name !== 'class' && attr.name !== 'data-theme' && document.documentElement.getAttribute(attr.name) !== attr.value) {
              document.documentElement.setAttribute(attr.name, attr.value);
            }
          });

          const newBodyAttrNames = new Set(Array.from(doc.body.attributes).map(a => a.name));
          Array.from(document.body.attributes).forEach(attr => {
            if (attr.name !== 'class' && attr.name !== 'data-theme' && !newBodyAttrNames.has(attr.name)) {
              document.body.removeAttribute(attr.name);
            }
          });
          Array.from(doc.body.attributes).forEach(attr => {
            if (attr.name !== 'class' && attr.name !== 'data-theme' && document.body.getAttribute(attr.name) !== attr.value) {
              document.body.setAttribute(attr.name, attr.value);
            }
          });
          if (document.documentElement.getAttribute('data-theme') !== theme) {
            document.documentElement.setAttribute('data-theme', theme);
          }
          if (document.body.getAttribute('data-theme') !== theme) {
            document.body.setAttribute('data-theme', theme);
          }

          // Sync Sidebar State
          const oldLis = Array.from(document.querySelectorAll('.sidebar-nav li'));
          const newLis = Array.from(doc.querySelectorAll('.sidebar-nav li'));

          // Sync Article Left Rail active post state on SPA navigation (prev/next or rail click)
          const oldArticleRail = document.querySelector('.docmd-article-rail');
          const newArticleRail = doc.querySelector('.docmd-article-rail');
          if (oldArticleRail && newArticleRail) {
            oldArticleRail.innerHTML = newArticleRail.innerHTML;
          }

          oldLis.forEach((oldLi, i) => {
            const newLi = newLis[i];
            if (newLi) {
              oldLi.classList.toggle('active', newLi.classList.contains('active'));
              oldLi.classList.toggle('active-parent', newLi.classList.contains('active-parent'));

              if (oldLi === _pendingNavToggleEl && _pendingNavToggleExpanded !== null) {
                oldLi.classList.toggle('expanded', _pendingNavToggleExpanded);
                oldLi.setAttribute('aria-expanded', String(_pendingNavToggleExpanded));
              } else if (newLi.classList.contains('active-parent') || newLi.classList.contains('expanded')) {
                oldLi.classList.add('expanded');
                oldLi.setAttribute('aria-expanded', 'true');
              }

              const oldA = oldLi.querySelector('a');
              const newA = newLi.querySelector('a');
              if (oldA && newA) {
                const newHref = newA.getAttribute('href');
                if (newHref !== null && newHref !== undefined && newHref !== '#') {
                  try {
                    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(newHref)) {
                      oldA.setAttribute('href', newHref);
                    } else {
                      const absoluteUrl = new URL(newHref, data.finalUrl || window.location.href);
                      oldA.setAttribute('href', absoluteUrl.pathname + absoluteUrl.hash);
                    }
                  } catch {
                    oldA.setAttribute('href', newHref);
                  }
                } else {
                  oldA.setAttribute('href', newHref !== null ? newHref : '#');
                }
                oldA.classList.toggle('active', newA.classList.contains('active'));
              }
            }
          });
          // Always clear one-shot parent toggle intent after applying it so future child clicks never re-collapse the parent
          _pendingNavToggleEl = null;
          _pendingNavToggleExpanded = null;

          // Sync Header, Brand, and Merged Menubar links so relative hrefs stay valid after SPA depth changes
          const oldHeaderLinks = Array.from(document.querySelectorAll('.sidebar-header a, a.logo-link, a.summer-logo, a.docmd-brand-title, .docmd-topbar-menu a, .docmd-topbar-right-links a, .docmd-mobile-menubar a'));
          const newHeaderLinks = Array.from(doc.querySelectorAll('.sidebar-header a, a.logo-link, a.summer-logo, a.docmd-brand-title, .docmd-topbar-menu a, .docmd-topbar-right-links a, .docmd-mobile-menubar a'));
          oldHeaderLinks.forEach((oldA, i) => {
            const newA = newHeaderLinks[i];
            if (newA) {
              const rawHref = newA.getAttribute('href');
              if (rawHref !== null && rawHref !== undefined && rawHref !== '#') {
                try {
                  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(rawHref)) {
                    oldA.setAttribute('href', rawHref);
                  } else {
                    const absoluteUrl = new URL(rawHref, data.finalUrl || window.location.href);
                    oldA.setAttribute('href', absoluteUrl.pathname + absoluteUrl.search + absoluteUrl.hash);
                  }
                } catch {
                  oldA.setAttribute('href', rawHref);
                }
              } else {
                oldA.setAttribute('href', rawHref !== null ? rawHref : '#');
              }
              oldA.classList.toggle('active', newA.classList.contains('active'));
            }
          });

          // Preserve docked AI Assistant prompt bar before swapping layout containers so SPA navigation never destroys it
          const activeAiBar = document.getElementById('docmd-ai-bar-wrap');
          const activeAiRoot = document.getElementById('docmd-ai-plugin-root');
          if (activeAiBar && activeAiRoot && activeAiBar.parentElement !== activeAiRoot) {
            activeAiBar.classList.remove('docmd-ai-bar-docked');
            activeAiRoot.appendChild(activeAiBar);
          }

          // Universal layout-aware DOM reconciliation:
          // - When outer sidebar/rail structure is unchanged (doc <-> doc, doc <-> reference,
          //   article <-> article), preserve the sidebar untouched and swap only page content.
          // - When outer rail structure changes (e.g. doc <-> article or doc <-> landing),
          //   swap the template's shell wrapper cleanly so ZERO full reload is needed and
          //   pageCache stays warm across every layout in the project.
          const curHasSidebar = !!document.querySelector('.sidebar, .summer-sidebar');
          const nextHasSidebar = !!doc.querySelector('.sidebar, .summer-sidebar');
          const curHasArticleRail = !!document.querySelector('.docmd-article-rail');
          const nextHasArticleRail = !!doc.querySelector('.docmd-article-rail');
          const structuralLayoutChanged = (curHasSidebar !== nextHasSidebar) || (curHasArticleRail !== nextHasArticleRail);

          let didFullShellSwap = false;
          if (structuralLayoutChanged) {
            const oldDefaultShell = document.querySelector('.docmd-shell');
            const newDefaultShell = doc.querySelector('.docmd-shell');
            const oldSummerShell = document.querySelector('.summer-layout');
            const newSummerShell = doc.querySelector('.summer-layout');

            if (oldDefaultShell && newDefaultShell) {
              oldDefaultShell.replaceChildren(...Array.from(newDefaultShell.childNodes));
              // Keep topbar sidebar toggle buttons synced with the new layout's sidebar state
              const oldTopbarLeft = document.querySelector('.docmd-topbar-left');
              const newTopbarLeft = doc.querySelector('.docmd-topbar-left');
              if (oldTopbarLeft && newTopbarLeft) {
                oldTopbarLeft.replaceChildren(...Array.from(newTopbarLeft.childNodes));
                initTopbarMenubarOverflow();
                initSwitcherAutoCompact();
              }
              didFullShellSwap = true;
            } else if (oldSummerShell && newSummerShell) {
              oldSummerShell.replaceChildren(...Array.from(newSummerShell.childNodes));
              const oldOuterFooter = document.querySelector('body > .summer-footer');
              const newOuterFooter = doc.querySelector('body > .summer-footer');
              if (oldOuterFooter && !newOuterFooter) {
                oldOuterFooter.remove();
              } else if (!oldOuterFooter && newOuterFooter) {
                oldSummerShell.insertAdjacentElement('afterend', document.importNode(newOuterFooter, true));
              } else if (oldOuterFooter && newOuterFooter) {
                oldOuterFooter.replaceWith(document.importNode(newOuterFooter, true));
              }
              didFullShellSwap = true;
            } else {
              // Classic template: sidebar sits directly inside <body> beside .main-content-wrapper
              const curSb = document.querySelector('aside.sidebar');
              const nextSb = doc.querySelector('aside.sidebar');
              const mainWrap = document.querySelector('.main-content-wrapper');
              if (curSb && !nextSb) {
                curSb.remove();
              } else if (!curSb && nextSb && mainWrap && mainWrap.parentElement) {
                mainWrap.parentElement.insertBefore(document.importNode(nextSb, true), mainWrap);
              }
            }

            if (didFullShellSwap) {
              // Normalize relative hrefs inside freshly mounted shell links against finalUrl
              document.querySelectorAll('.sidebar-nav a, .summer-sidebar a, .docmd-article-rail a, .docmd-topbar-left a').forEach(a => {
                const rawHref = a.getAttribute('href');
                if (!rawHref || rawHref === '#' || rawHref.startsWith('#') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(rawHref)) return;
                try {
                  const abs = new URL(rawHref, data.finalUrl || window.location.href);
                  a.setAttribute('href', abs.pathname + abs.search + abs.hash);
                } catch { /* ignore */ }
              });
              document.querySelectorAll('.sidebar, .summer-sidebar').forEach(sb => {
                sb.addEventListener('scroll', syncOpenDropdowns, { passive: true });
              });
            }
          }

          if (!didFullShellSwap) {
            const selectorsToSwap = [
              '.content-layout',
              '.docmd-breadcrumbs',
              '.docmd-menubar',
              '.docmd-banner',
              '.docmd-cookie-banner',
              '.page-header .header-title',
              '.page-footer',
              '.footer-complete',
              '.page-footer-actions',
              '.docmd-language-switcher .language-switcher-menu',
              '.docmd-version-dropdown .version-dropdown-menu',
              '.docmd-project-switcher .project-switcher-menu',
              '.summer-content__title',
              '.summer-content',
              '.summer-toc',
              '.summer-pageheader',
              '.summer-pagenav',
              '.summer-pagefooter',
              '.summer-footer',
              '.summer-subnav',
              '.summer-banner',
              '#docmd-raw-markdown',
              '.summer-sidebar nav'
            ];

            const swappedNodes = new Set();
            selectorsToSwap.forEach(selector => {
              const oldEls = document.querySelectorAll(selector);
              const newEls = doc.querySelectorAll(selector);
              oldEls.forEach((oldEl, idx) => {
                const newEl = newEls[idx];
                if (oldEl && newEl) {
                  let parent = oldEl.parentElement;
                  let parentSwapped = false;
                  while (parent) {
                    if (swappedNodes.has(parent)) {
                      parentSwapped = true;
                      break;
                    }
                    parent = parent.parentElement;
                  }
                  if (parentSwapped) return;

                  swappedNodes.add(oldEl);
                  oldEl.replaceChildren(...Array.from(newEl.childNodes));
                }
              });
            });
          }

          // Position scroll atomically inside the transition update so there is zero 1-frame snap or banner jump
          if (requestedHash) {
            try {
              const target = findTargetElement(requestedHash);
              if (target) target.scrollIntoView({ behavior: 'instant' });
            } catch { /* invalid selector - ignore */ }
          } else {
            // If user already scrolled past a non-fixed top banner, preserve that clean top offset
            // instead of jerking the sticky topbar downward to re-expose the top announcement bar
            const topBannerSlot = document.querySelector('.docmd-top-banner-slot');
            const bannerH = topBannerSlot ? topBannerSlot.offsetHeight : 0;
            const targetY = (bannerH > 0 && window.scrollY >= bannerH) ? bannerH : 0;
            window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          }

          syncBannerOffset();
          syncAiBarDock();
          syncScrollTopButton();
          hydrateSyncedTabs();
          injectCopyButtons();
          initializeTableExpand();
          initializeImageLightbox();
          initializeScrollSpy();
          updateTocClass();
          initializeHeroSliders();

          const varScript = Array.from(doc.querySelectorAll('script')).find(s => s.textContent && s.textContent.includes('window.__DOCMD_VARIABLES__'));
          if (varScript) {
            try {
              const jsonMatch = varScript.textContent.match(/window\.__DOCMD_VARIABLES__\s*=\s*(\{[\s\S]*?\});/);
              if (jsonMatch) {
                const newVars = JSON.parse(jsonMatch[1]);
                if (window.docmd && window.docmd.var && typeof window.docmd.var.set === 'function') {
                  window.docmd.var.set(newVars);
                }
              }
            } catch { /* ignore parse error */ }
          }
          if (window.docmd && window.docmd.var && typeof window.docmd.var.hydrate === 'function') {
            window.docmd.var.hydrate();
          }
        };

        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const transitionsEnabled = document.body.dataset.transitions !== 'false';

        // Swap page content directly and animate only the content pane with a
        // GPU-composited opacity fade (avoiding full-root ViewTransition bitmap
        // captures over sticky backdrop-filter headers and large sidebars, which
        // stall 40-120ms per click on Retina displays). Full-root ViewTransitions
        // remain reserved for light/dark theme switching.
        commitDomSwap();
        if (transitionsEnabled && !prefersReducedMotion) {
          const newMainContent = document.querySelector('.main-content, .summer-content');
          if (newMainContent) {
            newMainContent.classList.remove('docmd-spa-entering');
            void newMainContent.offsetWidth;
            newMainContent.classList.add('docmd-spa-entering');
          }
        }

        // Hydrate page plugins (git timestamps, OpenAPI panels, lightbox, Mermaid, Playground)
        // immediately after the swapped DOM is live without blocking frame capture.
        document.dispatchEvent(new CustomEvent('docmd:page-mounted', { detail: { url: finalUrl } }));

        const mountedContent = document.querySelector('.main-content, .summer-content');
        if (mountedContent) {
          executeScripts(mountedContent);
        }

        // Mount newly required page scripts AFTER the target DOM is live
        for (const item of scriptsToMount) {
          if (loadedScripts.has(item.src)) continue;
          loadedScripts.add(item.src);
          const fresh = document.createElement('script');
          for (const attr of Array.from(item.el.attributes)) {
            if (attr.name === 'src') continue;
            fresh.setAttribute(attr.name, attr.value);
          }
          fresh.src = item.src;
          document.body.appendChild(fresh);
        }

      } catch {
        window.location.assign(url);
      }
    }
    window.docmdNavigate = navigateTo;
  }

  // ---------------------------------------------------------------------------
  // Focus Mode (Zen Reading Experience - docmd v0.9.6)
  // ---------------------------------------------------------------------------
  function initializeFocusMode() {
    function setFocusMode(enabled) {
      if (enabled) {
        document.body.classList.add('focus-mode');
        try { localStorage.setItem('docmd-focus-mode', 'true'); } catch (_) { /* ignore */ }
      } else {
        document.body.classList.remove('focus-mode');
        try { localStorage.setItem('docmd-focus-mode', 'false'); } catch (_) { /* ignore */ }
      }
      try {
        window.dispatchEvent(new CustomEvent('docmd:focus-mode', { detail: { enabled } }));
      } catch (_) { /* ignore */ }
    }

    function toggleFocusMode() {
      if (!document.querySelector('.focus-mode-toggle-button, .docmd-focus-toolbar')) return;
      const isCurrentlyFocus = document.body.classList.contains('focus-mode');
      setFocusMode(!isCurrentlyFocus);
    }

    // Restore focus mode state if previously enabled and supported on this page
    try {
      if (localStorage.getItem('docmd-focus-mode') === 'true') {
        if (document.querySelector('.focus-mode-toggle-button, .docmd-focus-toolbar')) {
          document.body.classList.add('focus-mode');
        }
      }
    } catch (_) { /* ignore */ }

    // Wire focus mode and print buttons via event delegation
    document.addEventListener('click', (e) => {
      const focusBtn = e.target.closest('.focus-mode-toggle-button');
      if (focusBtn) {
        e.preventDefault();
        toggleFocusMode();
        return;
      }

      const printBtn = e.target.closest('.print-button');
      if (printBtn) {
        e.preventDefault();
        window.print();
        return;
      }
    });

    // Keyboard shortcuts: Alt+F to toggle focus mode, Escape to exit focus mode
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      const isInput = tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable);

      if (e.altKey && (e.key === 'f' || e.key === 'F')) {
        if (!isInput) {
          e.preventDefault();
          toggleFocusMode();
        }
      } else if (e.key === 'Escape') {
        const searchOpen = document.querySelector('.docmd-search-modal, .summer-search-dropdown:not([style*="display: none"])');
        if (!searchOpen && document.body.classList.contains('focus-mode')) {
          e.preventDefault();
          setFocusMode(false);
        }
      }
    });
  }

  // Track visible height of non-fixed top announcement banner so the sticky sidebar
  // fits the exact viewport height at scrollY=0 AND expands flush to the bottom when scrolled.
  function syncBannerOffset() {
    const slot = document.querySelector('.docmd-top-banner-slot');
    if (!slot || !slot.offsetHeight) {
      document.documentElement.style.setProperty('--docmd-banner-visible', '0px');
      return;
    }
    const rect = slot.getBoundingClientRect();
    const visible = Math.max(0, Math.min(rect.height, rect.bottom));
    document.documentElement.style.setProperty('--docmd-banner-visible', Math.round(visible) + 'px');
  }

  // Keep open floating dropdowns & action menus viewport-anchored on open, resize, or scroll
  function syncOpenDropdowns() {
    const openMenus = document.querySelectorAll('.docmd-version-dropdown.open, .docmd-language-switcher.open, .docmd-project-switcher.open, .docmd-action-pill.open');
    if (!openMenus.length) return;
    openMenus.forEach((container) => {
      const toggle = container.querySelector('.version-dropdown-toggle, .language-switcher-toggle, .project-switcher-toggle, .docmd-action-trigger');
      const menu = container.querySelector('.version-dropdown-menu, .language-switcher-menu, .project-switcher-menu, .docmd-action-menu');
      if (!toggle || !menu) return;
      const isActionPill = container.classList.contains('docmd-action-pill');
      const toggleRect = toggle.getBoundingClientRect();
      const viewportW = window.innerWidth || document.documentElement.clientWidth;
      const viewportH = window.innerHeight || document.documentElement.clientHeight;
      if (toggleRect.bottom < 0 || toggleRect.top > viewportH) {
        container.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        menu.style.position = '';
        menu.style.left = '';
        menu.style.right = '';
        menu.style.top = '';
        menu.style.bottom = '';
        menu.style.minWidth = '';
        menu.style.maxHeight = '';
        menu.style.zIndex = '';
        return;
      }
      const margin = 12;
      const gap = 7;
      menu.style.position = 'fixed';
      menu.style.zIndex = '2200';
      menu.style.right = 'auto';

      const desiredMinW = isActionPill
        ? 248
        : Math.max(toggleRect.width, menu.classList.contains('project-switcher-menu') ? 236 : 168);
      const maxAllowedW = Math.max(160, viewportW - margin * 2);
      const menuW = Math.min(Math.max(menu.getBoundingClientRect().width, desiredMinW), maxAllowedW);
      const alignRight = isActionPill || Boolean(container.closest('.header-right, .docmd-options-menu, .menubar-right, .summer-topbar__right, .summer-subnav__right'));
      let left = alignRight ? (toggleRect.right - menuW) : toggleRect.left;
      if (left + menuW > viewportW - margin) left = viewportW - margin - menuW;
      if (left < margin) left = margin;
      menu.style.left = Math.round(left) + 'px';

      const spaceBelow = viewportH - toggleRect.bottom - gap - margin;
      const spaceAbove = toggleRect.top - gap - margin;
      const openAbove = spaceBelow < 210 && spaceAbove > spaceBelow;
      const availableH = openAbove ? spaceAbove : spaceBelow;
      menu.style.maxHeight = Math.max(132, Math.min(420, Math.floor(availableH))) + 'px';
      if (openAbove) {
        menu.style.top = 'auto';
        menu.style.bottom = Math.round(viewportH - toggleRect.top + gap) + 'px';
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = Math.round(toggleRect.bottom + gap) + 'px';
      }
    });
  }

  // Dock AI Assistant prompt bar into the fixed bottom TOC utility dock on desktop (>1240px),
  // and cleanly restore it to the floating bottom container on narrow screens or TOC-less pages.
  function syncAiBarDock() {
    const aiRoot = document.getElementById('docmd-ai-plugin-root');
    const allBars = Array.from(document.querySelectorAll('#docmd-ai-bar-wrap'));
    if (!aiRoot || !allBars.length) return;

    // Deduplicate if lazy shell + core bundle ever raced
    while (allBars.length > 1) {
      const stale = allBars.shift();
      stale?.remove();
    }
    const barWrap = allBars[0];

    const slot = document.getElementById('docmd-toc-ai-slot');
    const tocSidebar = slot ? slot.closest('.toc-sidebar') : null;
    const canCheck = Boolean(slot && tocSidebar && document.body.classList.contains('docmd-v2') && window.innerWidth > 1240);
    let isTocVisible = false;
    if (canCheck) {
      const st = getComputedStyle(tocSidebar);
      isTocVisible = st.display !== 'none' && st.visibility !== 'hidden';
    }

    if (isTocVisible) {
      if (barWrap.parentElement !== slot) {
        slot.appendChild(barWrap);
      }
      barWrap.classList.add('docmd-ai-bar-docked');
    } else {
      barWrap.classList.remove('docmd-ai-bar-docked');
      if (barWrap.parentElement !== aiRoot) {
        aiRoot.appendChild(barWrap);
      }
    }
  }

  function syncScrollTopButton() {
    const scrolled = window.scrollY > 220;
    document.querySelectorAll('.docmd-scroll-top-btn').forEach(btn => {
      btn.classList.toggle('is-visible', scrolled);
    });
  }

  // ---------------------------------------------------------------------------
  // Synced Tabs & Code-Groups (language-agnostic cross-page persistence)
  // ---------------------------------------------------------------------------
  const TAB_SYNC_KEY = 'docmd-tab-sync';

  function activateTabContainer(container, index) {
    const navItems = Array.from(container.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item'));
    const tabPanes = Array.from(container.querySelectorAll(':scope > .docmd-tabs-content > .docmd-tab-pane'));
    if (index < 0 || index >= navItems.length) return;
    navItems.forEach((item, i) => {
      const active = i === index;
      item.classList.toggle('active', active);
      if (item.hasAttribute('aria-selected')) item.setAttribute('aria-selected', String(active));
    });
    tabPanes.forEach((pane, i) => {
      pane.classList.toggle('active', i === index);
    });
  }

  function readTabSyncState() {
    try {
      const raw = localStorage.getItem(TAB_SYNC_KEY);
      if (!raw) return { groups: {}, labels: {} };
      const parsed = JSON.parse(raw);
      return {
        groups: parsed && typeof parsed.groups === 'object' ? parsed.groups : {},
        labels: parsed && typeof parsed.labels === 'object' ? parsed.labels : {}
      };
    } catch {
      return { groups: {}, labels: {} };
    }
  }

  function saveTabSyncPreference(group, label) {
    try {
      const state = readTabSyncState();
      if (group && group !== 'auto') {
        state.groups[group] = label;
      }
      state.labels[label] = Date.now();
      localStorage.setItem(TAB_SYNC_KEY, JSON.stringify(state));
    } catch { /* ignore storage errors */ }
  }

  function hydrateSyncedTabs() {
    const containers = document.querySelectorAll('.docmd-tabs[data-tab-sync]');
    if (!containers.length) return;
    const state = readTabSyncState();

    containers.forEach((container) => {
      const group = container.getAttribute('data-tab-sync') || 'auto';
      const navItems = Array.from(container.querySelectorAll(':scope > .docmd-tabs-nav > .docmd-tabs-nav-item'));
      if (!navItems.length) return;

      // 1. Exact named group preference
      if (group !== 'auto' && state.groups[group]) {
        const idx = navItems.findIndex(item => item.getAttribute('data-tab-label') === state.groups[group]);
        if (idx !== -1) {
          activateTabContainer(container, idx);
          return;
        }
      }

      // 2. Most recently selected matching tab label (works across any language/ecosystem!)
      let bestIdx = -1;
      let bestTs = 0;
      navItems.forEach((item, i) => {
        const lbl = item.getAttribute('data-tab-label');
        const ts = lbl && state.labels[lbl] ? state.labels[lbl] : 0;
        if (ts > bestTs) {
          bestTs = ts;
          bestIdx = i;
        }
      });
      if (bestIdx !== -1) {
        activateTabContainer(container, bestIdx);
      }
    });
  }

  // Exclusive Accordion Group listener
  document.addEventListener('toggle', (e) => {
    const details = e.target;
    if (!details || details.tagName !== 'DETAILS' || !details.open) return;
    const group = details.closest('.docmd-accordion-group[data-accordion-exclusive="true"]');
    if (!group) return;
    group.querySelectorAll(':scope > details.collapsible[open]').forEach((sibling) => {
      if (sibling !== details) sibling.open = false;
    });
  }, true);

  // ---------------------------------------------------------------------------
  // Keyboard Shortcuts & Cheat Sheet Modal (`?`)
  // ---------------------------------------------------------------------------
  function initializeKeyboardShortcuts() {
    let dialogEl = null;
    let gPrefixTimer = null;
    let awaitingGSecond = false;

    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
    const modKey = isMac ? '⌘' : 'Ctrl';

    function ensureShortcutsDialog() {
      if (dialogEl && document.body.contains(dialogEl)) return dialogEl;
      dialogEl = document.createElement('dialog');
      dialogEl.className = 'docmd-shortcuts-dialog';
      dialogEl.setAttribute('aria-label', 'Keyboard shortcuts');

      const hasSearch = Boolean(document.querySelector('.docmd-search-trigger, .summer-search-btn, #docmd-search-trigger'));
      const hasAi = Boolean(document.getElementById('docmd-ai-plugin-root') || document.getElementById('docmd-ai-bar-wrap'));
      const hasFocus = Boolean(document.querySelector('.focus-mode-toggle, [data-focus-toggle]'));

      const rows = (items) => items.map(([keys, desc]) => {
        const kbdHtml = keys.map(k => `<kbd>${k}</kbd>`).join('<span class="docmd-kbd-sep">then</span>');
        return `<div class="docmd-shortcut-row"><span class="docmd-shortcut-desc">${desc}</span><span class="docmd-shortcut-keys">${kbdHtml}</span></div>`;
      }).join('');

      const navShortcuts = [
        [['←'], 'Previous page'],
        [['→'], 'Next page'],
        [['G', 'T'], 'Scroll to top'],
      ];
      if (hasSearch) navShortcuts.unshift([[`${modKey} K`], 'Open search']);
      if (hasAi) navShortcuts.splice(hasSearch ? 1 : 0, 0, [[`${modKey} I`], 'Ask AI assistant']);

      const uiShortcuts = [
        [['['], 'Toggle sidebar'],
        [['T'], 'Toggle light / dark theme'],
        [['?'], 'Show keyboard shortcuts'],
        [['Esc'], 'Close dialog or menu'],
      ];
      if (hasFocus) uiShortcuts.splice(2, 0, [['Alt F'], 'Toggle focus mode']);

      // audit-ignore: static keyboard shortcut cheat sheet (no user input)
      dialogEl.innerHTML =
        `<div class="docmd-shortcuts-card">` +
          `<div class="docmd-shortcuts-header">` +
            `<div class="docmd-shortcuts-title">Keyboard Shortcuts</div>` +
            `<button type="button" class="docmd-shortcuts-close" aria-label="Close shortcuts">&times;</button>` +
          `</div>` +
          `<div class="docmd-shortcuts-grid">` +
            `<div class="docmd-shortcuts-group"><div class="docmd-shortcuts-group-title">Navigation</div>${rows(navShortcuts)}</div>` +
            `<div class="docmd-shortcuts-group"><div class="docmd-shortcuts-group-title">Interface</div>${rows(uiShortcuts)}</div>` +
          `</div>` +
        `</div>`;

      dialogEl.addEventListener('click', (ev) => {
        if (ev.target === dialogEl || ev.target.closest('.docmd-shortcuts-close')) {
          dialogEl.close();
        }
      });

      document.body.appendChild(dialogEl);
      return dialogEl;
    }

    function toggleShortcutsDialog() {
      const dlg = ensureShortcutsDialog();
      if (dlg.open) dlg.close();
      else dlg.showModal();
    }

    window.docmdOpenShortcuts = toggleShortcutsDialog;

    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      const target = e.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      const isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable);
      if (isEditable) return;

      // Skip shortcuts when search modal or another modal is actually visible/open
      const searchModal = document.querySelector('.docmd-search-modal');
      const searchVisible = Boolean(searchModal && getComputedStyle(searchModal).display !== 'none');
      const modalOpen = searchVisible || Boolean(document.querySelector('.docmd-lightbox.open, dialog[open]:not(.docmd-shortcuts-dialog)'));
      if (modalOpen) return;

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleShortcutsDialog();
        return;
      }

      if (dialogEl && dialogEl.open) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // G then T -> scroll to top
      if (awaitingGSecond) {
        awaitingGSecond = false;
        if (gPrefixTimer) { clearTimeout(gPrefixTimer); gPrefixTimer = null; }
        if (e.key === 't' || e.key === 'T') {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      if (e.key === 'g' || e.key === 'G') {
        awaitingGSecond = true;
        if (gPrefixTimer) clearTimeout(gPrefixTimer);
        gPrefixTimer = setTimeout(() => { awaitingGSecond = false; gPrefixTimer = null; }, 800);
        return;
      }

      if (e.key === '[') {
        e.preventDefault();
        document.body.classList.toggle('sidebar-collapsed');
        try {
          localStorage.setItem('docmd-sidebar-collapsed', document.body.classList.contains('sidebar-collapsed'));
        } catch { /* ignore */ }
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        const themeBtn = document.querySelector('.theme-toggle-button');
        if (themeBtn) {
          e.preventDefault();
          themeBtn.click();
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        const prevLink = document.querySelector('.page-navigation a.prev-page, .summer-pagenav__prev');
        if (prevLink && prevLink.href) {
          e.preventDefault();
          prevLink.click();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        const nextLink = document.querySelector('.page-navigation a.next-page, .summer-pagenav__next');
        if (nextLink && nextLink.href) {
          e.preventDefault();
          nextLink.click();
        }
      }
    });
  }

  // 4. BOOTSTRAP
  function bootstrap() {
    if (document.body.dataset.bootstrapped === 'true') return;
    document.body.dataset.bootstrapped = 'true';

    if (localStorage.getItem('docmd-sidebar-collapsed') === 'true') {
      document.body.classList.add('sidebar-collapsed');
    }

    let _themeFadeTimer = null;
    document.querySelectorAll('.theme-toggle-button').forEach(btn => {
      btn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';

        const applyTheme = () => {
          document.documentElement.setAttribute('data-theme', nextTheme);
          document.body.setAttribute('data-theme', nextTheme);
          localStorage.setItem('docmd-theme', nextTheme);

          const lightLink = document.getElementById('hljs-light');
          const darkLink = document.getElementById('hljs-dark');
          if (lightLink && darkLink) {
            lightLink.disabled = nextTheme === 'dark';
            darkLink.disabled = nextTheme === 'light';
          }
        };

        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) {
          applyTheme();
          return;
        }

        // Smooth, slow melting crossfade across the entire viewport (including gradients and syntax blocks)
        if (typeof document.startViewTransition === 'function') {
          document.documentElement.classList.add('docmd-theme-transitioning');
          const vt = document.startViewTransition(() => {
            applyTheme();
          });
          vt.finished.finally(() => {
            document.documentElement.classList.remove('docmd-theme-transitioning');
          });
        } else {
          if (_themeFadeTimer) clearTimeout(_themeFadeTimer);
          document.documentElement.classList.add('docmd-theme-fading');
          applyTheme();
          _themeFadeTimer = setTimeout(() => {
            document.documentElement.classList.remove('docmd-theme-fading');
            _themeFadeTimer = null;
          }, 460);
        }
      });
    });

    syncBannerOffset();
    syncScrollTopButton();
    syncAiBarDock();

    // Watch direct children of body so lazy AI loader (#docmd-ai-plugin-root) re-docks cleanly
    // without triggering synchronous layout reflows on every nested subtree DOM mutation.
    if (typeof window.MutationObserver === 'function' && document.body.classList.contains('docmd-v2')) {
      let _aiDockRaf = 0;
      const aiDockObserver = new window.MutationObserver(() => {
        if (_aiDockRaf) return;
        _aiDockRaf = requestAnimationFrame(() => {
          _aiDockRaf = 0;
          syncAiBarDock();
        });
      });
      aiDockObserver.observe(document.body, { childList: true });
    }

    let _bannerRaf = 0;
    const onScrollOrResize = () => {
      if (_bannerRaf) return;
      _bannerRaf = requestAnimationFrame(() => {
        _bannerRaf = 0;
        syncBannerOffset();
        syncScrollTopButton();
        syncOpenDropdowns();
        syncAiBarDock();
      });
    };
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    document.querySelectorAll('.sidebar, .summer-sidebar').forEach(sb => {
      sb.addEventListener('scroll', syncOpenDropdowns, { passive: true });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.docmd-action-pill.open').forEach(p => {
          p.classList.remove('open');
          const b = p.querySelector('.docmd-action-trigger');
          if (b) b.setAttribute('aria-expanded', 'false');
        });
      }
    });

    hydrateSyncedTabs();
    injectCopyButtons();
    initializeTableExpand();
    initializeImageLightbox();
    initializeScrollSpy();
    updateTocClass();
    initializeHeroSliders();
    initializeSPA();
    initBanner();
    initCookieConsent();
    initTopbarMenubarOverflow();
    initSwitcherAutoCompact();
    initializeFocusMode();
    initializeKeyboardShortcuts();

    setTimeout(() => {
      // PWA Unregistration Safety Net:
      // If the PWA plugin is removed from docmd.config.js, the <link rel="manifest"> disappears.
      // We explicitly unregister all ghost service workers to safely kill the offline cache.
      if (window.location.protocol !== 'file:' && 'serviceWorker' in navigator && !document.querySelector('link[rel="manifest"]')) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
          registrations.forEach(reg => reg.unregister().catch(() => { }));
        });
      }

      const activeNav = document.querySelector('.sidebar-nav a.active');
      const sidebarNav = document.querySelector('.sidebar-nav');
      if (activeNav && sidebarNav) {
        sidebarNav.scrollTo({ top: activeNav.offsetTop - (sidebarNav.clientHeight / 2), behavior: 'instant' });
      }
      if (window.location.hash) {
        try {
          const target = findTargetElement(window.location.hash);
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        } catch { /* ignore */ }
      }
    }, 100);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
// ---------------------------------------------------------------------------
// Banner (new in 0.8.7)
// Per-session dismissable announcement bar. Stored in sessionStorage so a
// fresh visit re-shows the banner.
/* global sessionStorage */
// ---------------------------------------------------------------------------
function initBanner() {
  const banners = document.querySelectorAll('[data-docmd-banner]');
  if (!banners || !banners.length) return;

  banners.forEach((banner) => {
    const pos = banner.getAttribute('data-docmd-banner') || 'top';
    const isDismissible = banner.classList.contains('is-dismissible') || !!banner.querySelector('[data-docmd-banner-dismiss]');
    if (!isDismissible) return;

    const storageKey = 'docmd-banner-dismissed-' + pos;
    try {
      if (
        sessionStorage.getItem(storageKey) === '1' ||
        (pos === 'top' && sessionStorage.getItem('docmd-banner-dismissed') === '1')
      ) {
        banner.remove();
        if (pos === 'top') {
          document.body.classList.remove('has-banner');
          document.documentElement.style.setProperty('--docmd-banner-visible', '0px');
        }
        return;
      }
    } catch (_) { /* sessionStorage blocked — leave visible */ }

    const closeBtn = banner.querySelector('[data-docmd-banner-dismiss]');
    if (!closeBtn) return;
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      banner.style.transition = 'opacity 0.15s ease, max-height 0.25s ease, padding 0.25s ease, margin 0.25s ease';
      banner.style.overflow = 'hidden';
      banner.style.maxHeight = banner.offsetHeight + 'px';
      // Force reflow before collapsing
      void banner.offsetHeight;
      banner.style.opacity = '0';
      banner.style.maxHeight = '0';
      banner.style.padding = '0';
      banner.style.margin = '0';
      setTimeout(() => {
        banner.remove();
        if (pos === 'top') {
          document.body.classList.remove('has-banner');
          document.documentElement.style.setProperty('--docmd-banner-visible', '0px');
        }
        try {
          sessionStorage.setItem(storageKey, '1');
          if (pos === 'top') {
            sessionStorage.setItem('docmd-banner-dismissed', '1');
          }
        } catch (_) { /* ignore */ }
      }, 260);
    });
  });
}

// ---------------------------------------------------------------------------
// Cookie consent (new in 0.8.7)
// Opt-in. Shows a banner unless a previous choice is stored in
// localStorage. 'accept' / 'decline' values are persisted.
// ---------------------------------------------------------------------------
function initCookieConsent() {
  const banner = document.querySelector('[data-cookie-consent]');
  if (!banner) return;
  const STORAGE_KEY = 'docmd-cookie-consent';
  const expiryDays = parseInt(banner.getAttribute('data-cookie-expiry') || '180', 10);

  function readChoice() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.value || !parsed.expires) return null;
      if (Date.now() > parsed.expires) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed.value;
    } catch (_) { return null; }
  }

  function writeChoice(value) {
    try {
      const expires = Date.now() + (expiryDays * 24 * 60 * 60 * 1000);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ value, expires, ts: Date.now() }));
    } catch (_) { /* storage blocked — UI still works for this session */ }
  }

  if (readChoice()) return; // already chosen

  banner.hidden = false;

  banner.addEventListener('click', (e) => {
    const t = e.target.closest('[data-cookie-accept], [data-cookie-decline], [data-cookie-dismiss]');
    if (!t) return;
    if (t.hasAttribute('data-cookie-accept')) writeChoice('accept');
    else if (t.hasAttribute('data-cookie-decline')) writeChoice('decline');
    // dismiss counts as decline-but-silent
    else if (t.hasAttribute('data-cookie-dismiss')) writeChoice('dismissed');
    banner.hidden = true;
    // Fire a CustomEvent so themes/plugins can hook in.
    try {
      window.dispatchEvent(new CustomEvent('docmd:cookie-consent', { detail: { value: readChoice() || 'dismissed' } }));
    } catch (_) { /* ignore */ }
  });
}

// ---------------------------------------------------------------------------
// Topbar menubar horizontal overflow & faded edge masks (v0.11 Default UI)
// ---------------------------------------------------------------------------
function initTopbarMenubarOverflow() {
  if (initTopbarMenubarOverflow._ro) {
    try { initTopbarMenubarOverflow._ro.disconnect(); } catch { /* ignore */ }
    initTopbarMenubarOverflow._ro = null;
  }
  const menu = document.querySelector('body.docmd-v2 .docmd-topbar-menu');
  if (!menu) return;

  let _fadeRaf = 0;
  function syncFadeState() {
    if (_fadeRaf) return;
    _fadeRaf = requestAnimationFrame(() => {
      _fadeRaf = 0;
      const overflow = menu.scrollWidth - menu.clientWidth > 2;
      if (menu.classList.contains('is-overflowing') !== overflow) {
        menu.classList.toggle('is-overflowing', overflow);
      }
      if (!overflow) {
        menu.classList.remove('has-fade-left', 'has-fade-right');
        return;
      }
      const maxScroll = menu.scrollWidth - menu.clientWidth;
      menu.classList.toggle('has-fade-left', menu.scrollLeft > 2);
      menu.classList.toggle('has-fade-right', menu.scrollLeft < maxScroll - 2);
    });
  }

  menu.addEventListener('scroll', syncFadeState, { passive: true });
  menu.addEventListener('wheel', (e) => {
    if (!menu.classList.contains('is-overflowing')) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      menu.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  if (typeof window.ResizeObserver === 'function') {
    initTopbarMenubarOverflow._ro = new window.ResizeObserver(syncFadeState);
    initTopbarMenubarOverflow._ro.observe(menu);
    if (menu.parentElement) initTopbarMenubarOverflow._ro.observe(menu.parentElement);
  } else {
    window.addEventListener('resize', syncFadeState, { passive: true });
  }

  syncFadeState();
}

// ---------------------------------------------------------------------------
// Self-aware sidebar switcher auto-compact (v0.11)
// When sibling switchers (version, language, project) share a sidebar row and
// any label overflows (e.g. a version pill carrying a `beta` tag), progressively
// compact the language switcher (then version, if project is still cramped) to
// a crisp icon-only trigger. Falls back to stacked full-width rows only if a
// label would still truncate.
// ---------------------------------------------------------------------------
function initSwitcherAutoCompact() {
  if (initSwitcherAutoCompact._ro) {
    try { initSwitcherAutoCompact._ro.disconnect(); } catch { /* ignore */ }
    initSwitcherAutoCompact._ro = null;
  }
  const groups = Array.from(document.querySelectorAll('.sidebar-top-group, .sidebar-bottom-group'));
  if (groups.length === 0) return;

  const WRAPPER_SEL = ':scope > .sidebar-version-wrapper, :scope > .sidebar-language-wrapper, :scope > .sidebar-project-switcher-wrapper';

  function isCramped(wrapper) {
    if (wrapper.classList.contains('is-auto-compact')) return false;
    const toggle = wrapper.querySelector('button[class$="-toggle"]');
    if (!toggle || toggle.offsetWidth === 0) return false;
    const label = toggle.querySelector('.version-label, .language-label, .project-label');
    if (label && label.scrollWidth > label.clientWidth + 1) return true;
    return toggle.scrollWidth > toggle.clientWidth + 1;
  }

  function setCompact(wrapper, on) {
    wrapper.classList.toggle('is-auto-compact', on);
    const toggle = wrapper.querySelector('button[class$="-toggle"]');
    if (!toggle) return;
    if (on) {
      if (!toggle.getAttribute('title')) {
        const label = toggle.querySelector('.version-label, .language-label, .project-label');
        const tag = toggle.querySelector('.switcher-tag');
        const parts = [label?.textContent?.trim(), tag?.textContent?.trim()].filter(Boolean);
        if (parts.length) {
          toggle.setAttribute('title', parts.join(' · '));
          toggle.setAttribute('data-auto-title', '1');
        }
      }
    } else if (toggle.getAttribute('data-auto-title') === '1') {
      toggle.removeAttribute('title');
      toggle.removeAttribute('data-auto-title');
    }
  }

  let _raf = 0;
  function syncAll(force = false) {
    if (_raf) return;
    _raf = requestAnimationFrame(() => {
      _raf = 0;
      for (const group of groups) {
        if (!group.isConnected) continue;
        const curWidth = group.clientWidth;
        if (curWidth === 0) continue;
        if (!force && group.__docmdLastSwitcherWidth === curWidth) continue;
        group.__docmdLastSwitcherWidth = curWidth;
        const wrappers = Array.from(group.querySelectorAll(WRAPPER_SEL)).filter((w) => w.offsetParent !== null);
        for (const w of wrappers) {
          setCompact(w, false);
          w.classList.remove('is-auto-stacked');
        }
        if (wrappers.length < 2) continue;
        if (!wrappers.some(isCramped)) continue;

        const lang = wrappers.find((w) => w.classList.contains('sidebar-language-wrapper'));
        const ver = wrappers.find((w) => w.classList.contains('sidebar-version-wrapper'));
        const proj = wrappers.find((w) => w.classList.contains('sidebar-project-switcher-wrapper'));

        // Step 1: Compact language switcher first (languages icon is universally clear)
        if (lang && wrappers.some(isCramped)) {
          setCompact(lang, true);
        }

        // Step 2: If project switcher is present and still cramped, compact version too
        if (proj && ver && isCramped(proj)) {
          setCompact(ver, true);
        }

        // Step 3: If any non-compact switcher still truncates, stack them full-width cleanly
        if (wrappers.some(isCramped)) {
          for (const w of wrappers) {
            setCompact(w, false);
            w.classList.add('is-auto-stacked');
          }
        }
      }
    });
  }

  if (typeof window.ResizeObserver === 'function') {
    initSwitcherAutoCompact._ro = new window.ResizeObserver(() => syncAll(false));
    for (const group of groups) {
      initSwitcherAutoCompact._ro.observe(group);
    }
  } else {
    window.addEventListener('resize', () => syncAll(false), { passive: true });
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncAll(true)).catch(() => {});
  }
  syncAll(true);
}