/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/plugin-ai (lightweight lazy shell)
 * @license     MIT
 * --------------------------------------------------------------------
 *
 * Tiny (~1.5 KB) initial loader that renders the floating bottom prompt bar
 * immediately (zero layout shift) and dynamically loads the full 82 KB
 * `docmd-ai-core.js` engine only on first user intent (hover, focus, submit,
 * or Cmd/Ctrl+I shortcut).
 */

(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // Capture our own <script src="..."> URL at evaluation time so we can derive
  // `docmd-ai-core.js` accurately on http(s), subpaths (`config.base`), AND `file://`!
  const currentScript = document.currentScript as HTMLScriptElement | null;
  let coreScriptUrl = '';
  if (currentScript && currentScript.src) {
    coreScriptUrl = currentScript.src.replace(/docmd-ai\.js(\?.*)?$/, 'docmd-ai-core.js$1');
  }

  let loadingPromise: Promise<any> | null = null;

  function escapeAttr(raw: string): string {
    return String(raw || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function resolveCoreUrl(): string {
    if (coreScriptUrl) return coreScriptUrl;
    const scripts = document.querySelectorAll('script[src*="docmd-ai.js"]');
    const el = scripts[scripts.length - 1] as HTMLScriptElement | undefined;
    if (el && el.src) {
      return el.src.replace(/docmd-ai\.js(\?.*)?$/, 'docmd-ai-core.js$1');
    }
    const root = (window as any).DOCMD_ROOT || './';
    return `${root}assets/js/docmd-ai-core.js`;
  }

  function loadCore(action?: { openDrawer?: boolean; query?: string; focusBar?: boolean }): Promise<any> {
    if ((window as any).__docmd_ai_instance) {
      applyAction((window as any).__docmd_ai_instance, action);
      return Promise.resolve((window as any).__docmd_ai_instance);
    }
    if (loadingPromise) {
      return loadingPromise.then((inst) => {
        applyAction(inst, action);
        return inst;
      });
    }

    // Preserve any text the user already typed into the shell input before swap
    const shellInput = document.getElementById('docmd-ai-bar-input') as HTMLInputElement | null;
    const draftValue = shellInput ? shellInput.value : '';
    const hadFocus = document.activeElement === shellInput;

    loadingPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = resolveCoreUrl();
      s.defer = true;
      s.onload = () => {
        const inst = (window as any).__docmd_ai_instance;
        const realBarInput = document.getElementById('docmd-ai-bar-input') as HTMLInputElement | null;
        if (realBarInput && draftValue && !action?.query) {
          realBarInput.value = draftValue;
        }
        if ((hadFocus || action?.focusBar) && !action?.openDrawer && realBarInput) {
          realBarInput.focus();
          const len = realBarInput.value.length;
          try { realBarInput.setSelectionRange(len, len); } catch { /* ignore */ }
        }
        applyAction(inst, action);
        resolve(inst);
      };
      s.onerror = (err) => {
        loadingPromise = null;
        reject(err);
      };
      document.body.appendChild(s);
    });

    return loadingPromise;
  }

  function applyAction(inst: any, action?: { openDrawer?: boolean; query?: string; focusBar?: boolean }) {
    if (!inst || !action) return;
    if (action.query) {
      inst.openWithQuery?.(action.query);
    } else if (action.openDrawer) {
      inst.openDrawerPublic?.();
    }
  }

  function mountLazyShell() {
    if (document.getElementById('docmd-ai-plugin-root')) return;
    const rawCfg = (window as any).__docmd_ai_config || (window as any).__DOCMD_AI_CONFIG__;
    if (!rawCfg || rawCfg.enabled === false || rawCfg.assistant === false || rawCfg.chat === false) return;

    const i18n = (window as any).__DOCMD_AI_I18N__ || {};
    const pos = rawCfg.position || 'bottom-center';
    const placeholder = escapeAttr(rawCfg.placeholder || i18n['ai.inputPlaceholder'] || 'Ask AI Assistant...');

    const container = document.createElement('div');
    container.id = 'docmd-ai-plugin-root';
    container.className = `pos-${pos}`;
    container.setAttribute('data-lazy-shell', 'true');
    // audit-ignore: placeholder is escaped via escapeAttr() above
    container.innerHTML = `
      <div class="docmd-ai-bar-wrap" id="docmd-ai-bar-wrap">
        <form class="docmd-ai-prompt-bar" id="docmd-ai-bar-form">
          <span class="docmd-ai-sparkle-icon">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
          </span>
          <input type="text" class="docmd-ai-bar-input" id="docmd-ai-bar-input" placeholder="${placeholder}" autocomplete="off" />
          <span class="docmd-ai-shortcut-badge">⌘I</span>
          <button type="submit" class="docmd-ai-submit-btn" title="Send (Enter)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>
          </button>
        </form>
      </div>
    `;

    const tocSlot = document.getElementById('docmd-toc-ai-slot');
    const tocSidebar = tocSlot?.closest('.toc-sidebar') as HTMLElement | null;
    if (
      tocSlot &&
      tocSidebar &&
      document.body.classList.contains('docmd-v2') &&
      window.innerWidth > 1240
    ) {
      const st = getComputedStyle(tocSidebar);
      if (st.display !== 'none' && st.visibility !== 'hidden') {
        const barWrap = container.querySelector('#docmd-ai-bar-wrap');
        if (barWrap) {
          barWrap.classList.add('docmd-ai-bar-docked');
          tocSlot.appendChild(barWrap);
        }
      }
    }

    document.body.appendChild(container);

    // Preload core bundle on hover or focus so submit is instantaneous (attach directly on barWrap too in case docked)
    const activeBarWrap = document.getElementById('docmd-ai-bar-wrap') || container;
    activeBarWrap.addEventListener('pointerenter', () => { loadCore(); }, { once: true });
    const shellInput = activeBarWrap.querySelector('#docmd-ai-bar-input') as HTMLInputElement | null;
    shellInput?.addEventListener('focus', () => { loadCore({ focusBar: true }); }, { once: true });

    const shellForm = activeBarWrap.querySelector('#docmd-ai-bar-form');
    shellForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = shellInput?.value.trim() || '';
      if (!q) {
        loadCore({ openDrawer: true });
        return;
      }
      if (shellInput) shellInput.value = '';
      loadCore({ openDrawer: true, query: q });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if ((window as any).__docmd_ai_instance) {
        document.removeEventListener('keydown', onKeyDown);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        document.removeEventListener('keydown', onKeyDown);
        loadCore({ openDrawer: true });
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Expose programmatic open helper for "Ask docmd Assistant" menu button across all layouts
    (window as any).docmdOpenAssistant = (query?: string) => {
      const existing = (window as any).__docmd_ai_instance;
      if (existing) {
        applyAction(existing, { openDrawer: true, query });
      } else {
        loadCore({ openDrawer: true, query });
      }
    };
    window.addEventListener('docmd:open-ai', (ev: any) => {
      const q = ev?.detail?.query;
      (window as any).docmdOpenAssistant?.(q);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountLazyShell, { once: true });
  } else {
    mountLazyShell();
  }
})();
