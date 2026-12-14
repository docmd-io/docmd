/**
 * Client-side entry for @docmd/plugin-ai
 * docmd AI Assistant — Floating bottom prompt bar & floating sidebar drawer.
 * Features clean modern styling, adaptive light/dark theme, documentation RAG grounding, and Cmd+I shortcut.
 */

import { DocmdAssistantEngine, createStandardTools } from 'docmd-assistant';

export class DocmdAIAssistantUI {
  private engine: any = null;
  private container: HTMLElement | null = null;
  private isDrawerOpened = false;
  private isPending = false;
  private projectId = '';
  private isUnconfigured = false;
  private fetchExternalUrls = false;
  private endpoint = '';

  constructor() {
    const rawCfg = (window as any).__docmd_ai_config || (window as any).__DOCMD_AI_CONFIG__;
    if (!rawCfg || rawCfg.enabled === false || rawCfg.assistant === false || rawCfg.chat === false) {
      return;
    }
    const cfg = rawCfg;
    this.projectId = cfg.projectId || cfg.siteId || cfg.cloud?.projectId || cfg.cloud?.siteId || 'default';
    this.isUnconfigured = (!cfg.projectId || cfg.projectId === 'default') && !cfg.apiKey && !cfg.baseURL;
    this.fetchExternalUrls = cfg.fetchExternalUrls === true;
    this.endpoint = cfg.endpoint || (this.projectId ? 'https://api.docmd.io/v1/ai/chat' : '');

    const initialSystemPrompt = this.buildSystemPrompt();

    this.engine = new DocmdAssistantEngine({
      projectId: this.projectId,
      endpoint: this.endpoint || undefined,
      fetchExternalUrls: this.fetchExternalUrls,
      provider: cfg.provider,
      model: cfg.model,
      systemPrompt: initialSystemPrompt,
      reasoning: cfg.reasoning ?? false,
      contextWindow: cfg.contextWindow,
      formatToolResult: (toolName: string, _args: any, result: any) => {
        if (toolName === 'get_site_structure' && result && typeof result === 'object') {
          const navSummary = Array.isArray(result.navigation)
            ? result.navigation.slice(0, 40).map((n: any) => `- [${n.title || 'Page'}](${n.path || '/'})`).join('\n')
            : '';
          return {
            siteTitle: result.siteTitle,
            siteBaseUrl: result.siteBaseUrl,
            versions: result.versions,
            locales: result.locales,
            workspaceProjects: result.workspaceProjects,
            navigationSummary: navSummary
          };
        }
        if (toolName === 'read_documentation_page' && typeof result === 'object' && result?.content) {
          const content = String(result.content);
          if (content.length > 12000) {
            return {
              path: result.path,
              title: result.title,
              content: content.slice(0, 10000) + '\n...[content condensed for optimal context delivery]'
            };
          }
        }
        return result;
      },
      compactHistory: (history: any[]) => {
        const compacted = history.map(m => {
          if (typeof m.content === 'string' && m.content.includes('[Tool Result for')) {
            return {
              ...m,
              content: m.content.length > 400 ? m.content.slice(0, 400) + '...[prior tool result summary]' : m.content
            };
          }
          return m;
        });

        // When conversation turns exceed 6 messages, background-summarize older turns
        // to maintain token efficiency and fast response times
        if (compacted.length > 6) {
          const recent = compacted.slice(-3);
          const older = compacted.slice(0, -3);
          const summaries: string[] = [];
          for (const msg of older) {
            const sender = msg.sender || msg.role || 'user';
            const text = (msg.content || msg.text || '').replace(/\s+/g, ' ').trim();
            if (text.startsWith('[Tool Call') || text.startsWith('[Tool Result')) continue;
            if (sender === 'user') {
              summaries.push(`User asked: "${text.slice(0, 100)}"`);
            } else if (sender === 'assistant') {
              summaries.push(`Assistant covered: "${text.slice(0, 120)}"`);
            }
          }
          if (summaries.length > 0) {
            const summaryMessage = {
              sender: 'user',
              role: 'user',
              content: `[Previous conversation recap: ${summaries.join('; ')}]`
            };
            return [summaryMessage, ...recent];
          }
        }
        return compacted;
      },
      transformContext: (context: string) => {
        if (context.length > 38000) {
          return context.slice(0, 38000) + '\n...[Context boundary preserved]';
        }
        return context;
      }
    } as any);

    const isSemanticUsable = cfg.searchCapabilities?.semantic === true;

    // Register standard tools with custom search and robust single-page/URL reader
    const standardTools = createStandardTools(
      async (query: string) => {
        return await this.searchAllWorkspaceIndexes(query);
      },
      async (pagePath: string) => {
        try {
          const trimmedPath = (pagePath || '').trim();
          let parsedUrl: URL | null = null;
          let isExternal = /^https?:\/\//i.test(trimmedPath) || trimmedPath.startsWith('//');
          if (typeof location !== 'undefined') {
            try {
              parsedUrl = new URL(trimmedPath, location.origin);
              if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
                return { title: pagePath, content: `Error: Unsupported URL protocol for "${pagePath}".` };
              }
              isExternal = parsedUrl.origin !== location.origin;
            } catch {
              return { title: pagePath, content: `Error: Invalid URL "${pagePath}".` };
            }
          }

          let targetUrl = parsedUrl ? parsedUrl.href : trimmedPath;
          if (isExternal) {
            // Check if external URL fetching is enabled (from docmd.config.json or Cloud Relay override)
            if (!this.fetchExternalUrls) {
              return {
                title: pagePath,
                content: `External URL data fetching is disabled for this documentation site. To enable reading external URLs, set "fetchExternalUrls: true" in docmd.config.json or enable it in the docmd Cloud portal project settings.`
              };
            }

            // Block private, loopback, link-local, CGNAT, IPv6 ULA/mapped, and cloud metadata endpoints (CWE-918)
            const host = parsedUrl ? parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '') : '';
            const isPrivateHost =
              !host ||
              host === 'localhost' ||
              host.endsWith('.local') ||
              host.endsWith('.internal') ||
              host === '::1' ||
              host === '::' ||
              host === '0.0.0.0' ||
              /^::ffff:/i.test(host) ||
              /^f[cd][0-9a-f]{2}:/i.test(host) ||
              /^fe[89ab][0-9a-f]:/i.test(host) ||
              /^127\./.test(host) ||
              /^10\./.test(host) ||
              /^0\./.test(host) ||
              /^169\.254\./.test(host) ||
              /^192\.168\./.test(host) ||
              /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
              /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
              /^\d+$/.test(host) ||
              /^0x[0-9a-f]+$/i.test(host) ||
              host === 'metadata.google.internal';
            if (isPrivateHost) {
              return {
                title: pagePath,
                content: `Error: Blocked private, loopback, or metadata network address "${pagePath}".`
              };
            }

            // 1. First attempt direct browser fetch (for CORS-enabled endpoints, public APIs, or raw files)
            try {
              const directRes = await fetch(targetUrl, { credentials: 'omit', referrerPolicy: 'no-referrer' });
              if (directRes.ok) {
                const html = await directRes.text();
                if (typeof DOMParser !== 'undefined') {
                  const parser = new DOMParser();
                  const doc = parser.parseFromString(html, 'text/html');
                  const mainContent = doc.querySelector('main, article, [role="main"], body');
                  const title = doc.querySelector('h1, title')?.textContent?.trim() || pagePath;
                  const text = mainContent ? (mainContent.textContent || '').replace(/\s+/g, ' ').trim() : '';
                  return {
                    title,
                    content: text.slice(0, 12000) || `Document loaded from "${pagePath}", but contained no readable text.`
                  };
                }
                return { title: pagePath, content: html.slice(0, 10000) };
              }
            } catch {
              // Direct browser fetch failed (often CORS or network restrictions); fall back to Cloud Relay proxy
            }

            // 2. Fallback: Use Cloud Relay server-side URL fetch proxy
            if (this.endpoint || this.projectId) {
              try {
                let relayFetchUrl = 'https://api.docmd.io/v1/ai/fetch';
                if (this.endpoint) {
                  relayFetchUrl = this.endpoint.replace(/\/chat\/?$/, '/fetch');
                }
                const proxyRes = await fetch(relayFetchUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Docmd-Plugin': 'docmd/plugins/ai'
                  },
                  body: JSON.stringify({
                    url: pagePath,
                    projectId: this.projectId
                  })
                });
                const proxyData = await proxyRes.json();
                if (proxyRes.ok && proxyData.ok) {
                  return {
                    title: proxyData.title || pagePath,
                    content: proxyData.content || ''
                  };
                } else if (proxyData.error) {
                  return {
                    title: pagePath,
                    content: `Error fetching "${pagePath}": ${proxyData.error}`
                  };
                }
              } catch (proxyErr: any) {
                return {
                  title: pagePath,
                  content: `Error: Unable to fetch external URL "${pagePath}": ${proxyErr?.message || proxyErr}`
                };
              }
            }

            return {
              title: pagePath,
              content: `Error: Unable to fetch external URL "${pagePath}". Direct browser request was restricted by CORS and no relay proxy is available.`
            };
          }

          // Same-origin documentation page fetch:
          targetUrl = pagePath.startsWith('/')
            ? (typeof location !== 'undefined' ? new URL(pagePath, location.origin).href : pagePath)
            : (typeof location !== 'undefined' ? new URL(pagePath, location.href).href : pagePath);

          const res = await fetch(targetUrl);
          if (!res.ok) {
            return {
              title: pagePath,
              content: `Error: Document not found or inaccessible at "${pagePath}" (HTTP ${res.status}). The page does not exist.`
            };
          }
          const html = await res.text();
          if (typeof DOMParser !== 'undefined') {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const mainContent = doc.querySelector('main, article, [role="main"], body');
            const title = doc.querySelector('h1, title')?.textContent?.trim() || pagePath;
            const text = mainContent ? (mainContent.textContent || '').replace(/\s+/g, ' ').trim() : '';
            return {
              title,
              content: text.slice(0, 10000) || `Document loaded from "${pagePath}", but contained no readable text.`
            };
          }
          return {
            title: pagePath,
            content: html.slice(0, 8000)
          };
        } catch (err: any) {
          return {
            title: pagePath,
            content: `Error: Failed to load page "${pagePath}": ${err?.message || err}`
          };
        }
      }
    );
    for (const tool of standardTools) {
      this.engine.registerTool(tool);
    }

    this.engine.registerTool({
      name: 'get_site_structure',
      description: 'Get the complete documentation site structure, including available versions (current and historical), supported languages/locales, workspace projects, search capabilities, and page navigation hierarchy with titles and URLs.',
      parameters: {
        type: 'object',
        properties: {}
      },
      execute: async () => {
        return this.getSiteStructure();
      }
    });

    this.engine.registerTool({
      name: 'search_documentation',
      description: `Search documentation pages across all projects in this workspace using full-text keyword matching ${isSemanticUsable ? 'and semantic vector search' : '(keyword search active; semantic search disabled)'}. Always supply concise, targeted search terms for highest accuracy. You can optionally filter by version (e.g. "0.9.0", "0.8.0", "latest") or workspace project (e.g. "/", "assistant", "search").`,
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Targeted search query keywords or phrases (e.g. "installation", "quickstart", "api reference", "release notes", "configuration").'
          },
          version: {
            type: 'string',
            description: 'Optional documentation version filter (e.g. "0.9.0", "0.8.0", "latest", "09", "08") to search exclusively in that version branch.'
          },
          project: {
            type: 'string',
            description: 'Optional workspace project name or prefix filter (e.g. "/", "assistant", "search") to search within a specific project.'
          }
        },
        required: ['query']
      },
      execute: async (rawArgs: any) => {
        const query = typeof rawArgs === 'string'
          ? rawArgs
          : (rawArgs?.query || rawArgs?.q || rawArgs?.search_query || rawArgs?.text || rawArgs?.input || '');
        const project = typeof rawArgs === 'object' ? (rawArgs?.project || rawArgs?.projectFilter) : undefined;
        const version = typeof rawArgs === 'object' ? (rawArgs?.version || rawArgs?.versionFilter) : undefined;
        return await this.searchAllWorkspaceIndexes(query, project, version);
      }
    });

    if (typeof document !== 'undefined') {
      this.mount();
    }
  }



  private renderSuggestionsHtml(): string {
    const cfg = (window as any).__docmd_ai_config || {};
    const rawSuggestions = cfg.suggestions;

    const genericOptions = [
      { label: 'How do I get started?', prompt: 'How do I get started with this project?' },
      { label: 'Key Features', prompt: 'What are the main features documented here?' },
      { label: 'Installation & Setup', prompt: 'How do I install and set up this project?' },
      { label: 'Configuration Options', prompt: 'What configuration options are available?' },
      { label: 'Quick Example', prompt: 'Can you show me a quick usage example from the docs?' }
    ];

    let items: Array<{ label: string; prompt: string }> = [];

    if (Array.isArray(rawSuggestions) && rawSuggestions.length > 0) {
      items = rawSuggestions.map((item: any) => {
        if (typeof item === 'string') {
          return { label: item, prompt: item };
        }
        return {
          label: item.label || item.prompt || item.title || 'Question',
          prompt: item.prompt || item.label || item.title || item
        };
      });
    } else {
      const shuffled = [...genericOptions].sort(() => Math.random() - 0.5);
      items = shuffled.slice(0, 2);
    }

    const buttons = items
      .map(item => `<button class="docmd-ai-pill-btn" data-prompt="${this.escapeHtml(item.prompt)}">${this.escapeHtml(item.label)}</button>`)
      .join('');

    return `<div class="docmd-ai-suggestions-row">${buttons}</div>`;
  }

  private mount(): void {
    const existingRoot = document.getElementById('docmd-ai-plugin-root');
    if (existingRoot) {
      if (existingRoot.getAttribute('data-lazy-shell') === 'true') {
        existingRoot.remove();
        // Remove any previously docked lazy bar inside #docmd-toc-ai-slot so duplicates never appear
        document.querySelectorAll('#docmd-ai-bar-wrap').forEach(el => el.remove());
      } else {
        return;
      }
    }

    const rawCfg = (window as any).__docmd_ai_config || (window as any).__DOCMD_AI_CONFIG__;
    if (!rawCfg || rawCfg.enabled === false || rawCfg.assistant === false || rawCfg.chat === false) return;
    const cfg = rawCfg;
    const i18n = (window as any).__DOCMD_AI_I18N__ || {};

    const allowedPos = ['bottom-center', 'bottom-right', 'bottom-left'];
    const pos = allowedPos.includes(cfg.position) ? cfg.position : 'bottom-center';
    const placeholder = this.escapeHtml(cfg.placeholder || i18n['ai.inputPlaceholder'] || 'Ask AI Assistant...');
    const greeting = this.escapeHtml(cfg.greeting || i18n['ai.greeting'] || 'Hello! Ask me anything about this documentation.');
    const chatTitle = this.escapeHtml(i18n['ai.chatTitle'] || 'AI Assistant');
    const clearTitle = this.escapeHtml(i18n['ai.clearChat'] || 'Clear History');
    const closeTitle = this.escapeHtml(i18n['ai.close'] || 'Close AI Assistant');
    const poweredBy = this.escapeHtml(i18n['ai.poweredBy'] || 'Powered by docmd assistant');

    this.container = document.createElement('div');
    this.container.id = 'docmd-ai-plugin-root';
    this.container.className = `pos-${pos}`;
    // audit-ignore: all interpolated config/i18n strings are pre-escaped via escapeHtml()
    this.container.innerHTML = `
      <!-- Floating Bottom Prompt Bar -->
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

      <!-- Floating Sidebar Drawer / Anchored Chat Card -->
      <div class="docmd-ai-drawer" id="docmd-ai-drawer">
        <div class="docmd-ai-drawer-header">
          <div class="docmd-ai-header-left">
            <span class="docmd-ai-status-dot"></span>
            <span class="docmd-ai-title-text">${chatTitle}</span>
          </div>
          <div class="docmd-ai-header-right">
            <button class="docmd-ai-icon-action" id="docmd-ai-clear-btn" title="${clearTitle}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
            <button class="docmd-ai-icon-action" id="docmd-ai-close-btn" title="${closeTitle}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>

        <div class="docmd-ai-messages-list" id="docmd-ai-messages">
          <div class="docmd-ai-chat-bubble assistant">
            ${greeting}
            ${this.renderSuggestionsHtml()}
          </div>
        </div>

        <div class="docmd-ai-drawer-footer">
          <form class="docmd-ai-drawer-form" id="docmd-ai-drawer-form">
            <input type="text" class="docmd-ai-drawer-input" id="docmd-ai-drawer-input" placeholder="${placeholder}" autocomplete="off" />
            <button type="submit" class="docmd-ai-drawer-send-btn" title="Send (Enter)">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>
            </button>
          </form>
          <div class="docmd-ai-footer-branding">
            <a href="https://docmd.io/assistant/" target="_blank" rel="noopener noreferrer" class="docmd-ai-footer-link">${poweredBy}</a>
          </div>
        </div>
      </div>
    `;

    // Synchronously dock the prompt bar into the right TOC rail on Default Template desktop
    // BEFORE appending to body, so the floating bottom-center bar never flashes or duplicates.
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
        const barWrap = this.container.querySelector('#docmd-ai-bar-wrap');
        if (barWrap) {
          barWrap.classList.add('docmd-ai-bar-docked');
          tocSlot.appendChild(barWrap);
        }
      }
    }

    document.body.appendChild(this.container);
    this.bindEvents();
  }



  private bindEvents(): void {
    const barWrap = document.getElementById('docmd-ai-bar-wrap');
    const barForm = document.getElementById('docmd-ai-bar-form');
    const barInput = document.getElementById('docmd-ai-bar-input') as HTMLInputElement;

    const drawer = document.getElementById('docmd-ai-drawer');
    const closeBtn = document.getElementById('docmd-ai-close-btn');
    const clearBtn = document.getElementById('docmd-ai-clear-btn');
    const drawerForm = document.getElementById('docmd-ai-drawer-form');
    const drawerInput = document.getElementById('docmd-ai-drawer-input') as HTMLInputElement;

    barForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.isPending) return;
      const query = barInput.value.trim();
      barInput.value = '';
      this.openDrawer();
      if (query) {
        this.submitQuery(query);
      } else {
        drawerInput?.focus();
      }
    });

    closeBtn?.addEventListener('click', () => this.closeDrawer());
    clearBtn?.addEventListener('click', () => this.clearChat());

    drawerForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.isPending) return;
      const query = drawerInput.value.trim();
      if (!query) return;
      drawerInput.value = '';
      this.submitQuery(query);
    });

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        if (this.isDrawerOpened) {
          this.closeDrawer();
        } else {
          this.openDrawer();
          drawerInput?.focus();
        }
      } else if (e.key === 'Escape' && this.isDrawerOpened) {
        this.closeDrawer();
      }
    });

    const msgsContainer = document.getElementById('docmd-ai-messages');
    msgsContainer?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;

      const copyBtn = target.closest('.docmd-ai-code-copy-btn') as HTMLButtonElement | null;
      if (copyBtn) {
        const wrap = copyBtn.closest('.docmd-ai-code-wrap');
        const codeEl = wrap?.querySelector('code');
        if (codeEl) {
          const textToCopy = codeEl.textContent || '';
          const copySvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
          const checkSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          navigator.clipboard.writeText(textToCopy).then(() => {
            copyBtn.classList.add('copied');
            copyBtn.innerHTML = `${checkSvg}<span>Copied</span>`;
            setTimeout(() => {
              copyBtn.classList.remove('copied');
              copyBtn.innerHTML = `${copySvg}<span>Copy</span>`;
            }, 2000);
          }).catch((err) => {
            console.error('[docmd-ai] Failed to copy code snippet:', err);
          });
        }
        return;
      }

      // Assistant Message Copy Button
      const msgCopyBtn = target.closest('.copy-msg-btn') as HTMLButtonElement | null;
      if (msgCopyBtn) {
        const bubble = msgCopyBtn.closest('.docmd-ai-chat-bubble');
        const contentEl = bubble?.querySelector('.docmd-ai-content') || bubble;
        const textToCopy = contentEl ? (contentEl.textContent || '').trim() : '';
        if (textToCopy) {
          const checkSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          const copySvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
          navigator.clipboard.writeText(textToCopy).then(() => {
            msgCopyBtn.classList.add('copied');
            msgCopyBtn.innerHTML = `${checkSvg} <span>Copied</span>`;
            setTimeout(() => {
              msgCopyBtn.classList.remove('copied');
              msgCopyBtn.innerHTML = `${copySvg} <span>Copy</span>`;
            }, 2000);
          }).catch((err) => {
            console.error('[docmd-ai] Failed to copy message:', err);
          });
        }
        return;
      }

      // Assistant Message Retry Button
      const retryBtn = target.closest('.retry-msg-btn') as HTMLButtonElement | null;
      if (retryBtn) {
        if (this.isPending) return;
        const prompt = retryBtn.getAttribute('data-prompt');
        if (prompt) {
          this.submitQuery(prompt);
        }
        return;
      }

      // User Message Edit/Reuse Prompt Button
      const editPromptBtn = target.closest('.edit-prompt-btn') as HTMLButtonElement | null;
      if (editPromptBtn) {
        const prompt = editPromptBtn.getAttribute('data-prompt');
        if (prompt && drawerInput) {
          drawerInput.value = prompt;
          drawerInput.focus();
        }
        return;
      }

      if (target && target.classList.contains('docmd-ai-pill-btn')) {
        if (this.isPending) return;
        const prompt = target.getAttribute('data-prompt');
        if (prompt) {
          this.openDrawer();
          this.submitQuery(prompt);
        }
      }
    });
  }

  private setPendingState(pending: boolean): void {
    this.isPending = pending;

    const barInput = document.getElementById('docmd-ai-bar-input') as HTMLInputElement;
    const barSubmitBtn = document.querySelector('#docmd-ai-bar-form button[type="submit"]') as HTMLButtonElement;
    const drawerInput = document.getElementById('docmd-ai-drawer-input') as HTMLInputElement;
    const drawerSubmitBtn = document.querySelector('#docmd-ai-drawer-form button[type="submit"]') as HTMLButtonElement;
    const pillBtns = document.querySelectorAll('.docmd-ai-pill-btn') as NodeListOf<HTMLButtonElement>;

    if (barInput) barInput.disabled = pending;
    if (barSubmitBtn) barSubmitBtn.disabled = pending;
    if (drawerInput) drawerInput.disabled = pending;
    if (drawerSubmitBtn) drawerSubmitBtn.disabled = pending;

    pillBtns.forEach(btn => {
      btn.disabled = pending;
      if (pending) btn.classList.add('disabled');
      else btn.classList.remove('disabled');
    });

    const barForm = document.getElementById('docmd-ai-bar-form');
    const drawerForm = document.getElementById('docmd-ai-drawer-form');
    if (pending) {
      barForm?.classList.add('pending');
      drawerForm?.classList.add('pending');
    } else {
      barForm?.classList.remove('pending');
      drawerForm?.classList.remove('pending');
    }
  }

  private openDrawer(): void {
    this.isDrawerOpened = true;
    const barWrap = document.getElementById('docmd-ai-bar-wrap');
    const drawer = document.getElementById('docmd-ai-drawer');
    barWrap?.classList.add('hidden');
    drawer?.classList.add('open');
    if (typeof document !== 'undefined' && document.body.classList.contains('tc-panel-open')) {
      document.body.classList.remove('tc-panel-open');
    }
  }

  private closeDrawer(): void {
    this.isDrawerOpened = false;
    const barWrap = document.getElementById('docmd-ai-bar-wrap');
    const drawer = document.getElementById('docmd-ai-drawer');
    drawer?.classList.remove('open');
    barWrap?.classList.remove('hidden');
  }

  private buildSystemPrompt(): string {
    const cfg = (window as any).__docmd_ai_config || {};
    const currentUrl = typeof location !== 'undefined' ? location.href : '';
    const siteTitle = cfg.siteTitle || (typeof document !== 'undefined' ? document.title : 'Documentation');
    const isWorkspace = !!(cfg.isWorkspace && Array.isArray(cfg.workspaceProjects) && cfg.workspaceProjects.length > 0);
    const getSiteBaseUrl = (): string => {
      const cfg = (window as any).__docmd_ai_config || {};
      let base = cfg.siteBase || '/';
      if (typeof location !== 'undefined') {
        const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (isLocal && base !== '/' && !location.pathname.startsWith(base)) {
          base = '/';
        }
        return new URL(base.startsWith('/') ? base : '/' + base, location.origin).href;
      }
      return base;
    };
    const siteBaseUrl = getSiteBaseUrl();

    // 1. Versioning Context (Dynamically extracted from site config)
    const versionsObj = cfg.versions || {};
    const hasVersions = !!(versionsObj && (Array.isArray(versionsObj.all) || versionsObj.current));
    const allVersions: Array<{ id: string; label: string; dir: string }> = Array.isArray(versionsObj.all)
      ? versionsObj.all
      : (versionsObj.current ? [{ id: versionsObj.current, label: versionsObj.current, dir: `v${versionsObj.current}` }] : []);

    const defaultVer = allVersions.find(v => v.id === versionsObj.current) || allVersions[0] || null;
    let activeVersion = defaultVer;
    if (typeof location !== 'undefined' && allVersions.length > 0) {
      for (const v of allVersions) {
        const vDir = v.dir || v.id;
        if (location.pathname.includes(`/${vDir}/`)) {
          activeVersion = v;
          break;
        }
      }
    }

    // 2. Locale / i18n Context (Dynamically extracted from site config)
    const i18nObj = cfg.i18n || {};
    const hasLocales = !!(i18nObj && (Array.isArray(i18nObj.locales) || i18nObj.default));
    const defaultLocaleId = i18nObj.default || 'en';
    const allLocales: Array<{ id: string; label: string }> = Array.isArray(i18nObj.locales)
      ? i18nObj.locales
      : [{ id: defaultLocaleId, label: 'Default' }];

    const defaultLocale = allLocales.find(l => l.id === defaultLocaleId) || allLocales[0];
    let activeLocale = defaultLocale;
    if (typeof location !== 'undefined' && allLocales.length > 0) {
      const pathParts = location.pathname.split('/');
      const foundLoc = allLocales.find(l => pathParts.includes(l.id));
      if (foundLoc) activeLocale = foundLoc;
    }

    // 3. Active Workspace Project Context (Dynamically extracted from site config)
    let currentProjectName = 'Main Documentation';
    let currentProjectPrefix = '/';
    if (isWorkspace && Array.isArray(cfg.workspaceProjects)) {
      const matchProj = cfg.workspaceProjects.find((p: any) => {
        const pPrefix = (p.prefix || '/').replace(/^\/|\/$/g, '');
        return pPrefix && typeof location !== 'undefined' && location.pathname.includes(`/${pPrefix}`);
      });
      if (matchProj) {
        currentProjectName = matchProj.name || matchProj.prefix;
        currentProjectPrefix = matchProj.prefix || '/';
      } else {
        const rootProj = cfg.workspaceProjects.find((p: any) => p.prefix === '/');
        if (rootProj) currentProjectName = rootProj.name || 'Main Documentation';
      }
    }

    let workspaceContext = `
SITE & ENVIRONMENT CONTEXT:
- Site Title: "${siteTitle}"
- Site Base URL: ${siteBaseUrl}
- Current Page URL: ${currentUrl}
- Current Active Project: "${currentProjectName}" (Prefix: "${currentProjectPrefix}")`;

    if (hasVersions && defaultVer && activeVersion) {
      const versionsListStr = allVersions.map(v => `${v.label}${v.id === defaultVer.id ? ' (latest/default)' : ''}`).join(', ');
      workspaceContext += `
- Active Version: ${activeVersion.label} (Directory: "${activeVersion.dir || activeVersion.id}")
- Default / Latest Version: ${defaultVer.label}
- Available Versions: ${versionsListStr}`;
    }

    if (hasLocales && activeLocale) {
      const localesListStr = allLocales.map(l => `${l.label} ("${l.id}")${l.id === defaultLocaleId ? ' (default)' : ''}`).join(', ');
      workspaceContext += `
- Active Locale: ${activeLocale.label} ("${activeLocale.id}")
- Available Locales: ${localesListStr}`;
    }

    if (isWorkspace && Array.isArray(cfg.workspaceProjects)) {
      const projectsList = cfg.workspaceProjects.map((p: any, idx: number) => {
        const pName = p.name || p.prefix;
        const pPrefix = p.prefix || '/';
        const pAbsUrl = typeof location !== 'undefined' ? new URL(pPrefix.replace(/^\//, ''), siteBaseUrl).href : pPrefix;
        const isCurrent = pName === currentProjectName ? ' [CURRENT PAGE PROJECT]' : '';
        return `  ${idx + 1}. Project "${pName}" (Prefix: "${pPrefix}", URL: ${pAbsUrl})${isCurrent}`;
      }).join('\n');

      workspaceContext += `
- Multi-Project Workspace Setup: Active (${cfg.workspaceProjects.length} Projects)
- Available Workspace Projects:
${projectsList}`;
    }

    workspaceContext += `

CRITICAL SCOPE & NAVIGATION RULES:
1. SCOPE PRIORITIZATION: Prioritize answers using content from the Current Active Project ("${currentProjectName}")${hasVersions && activeVersion ? `, active version branch (${activeVersion.label})` : ''}${hasLocales && activeLocale ? `, and active language (${activeLocale.label})` : ''}.
2. STRICT ACTIVE / LATEST VERSION ONLY: ONLY cite, explain, recommend, and link to pages from the active version (${activeVersion?.label || defaultVer?.label}) or latest branch (${defaultVer?.label}). Never suggest, cite, or list deprecated historical versions unless the user explicitly asks for an older version.
3. DETERMINISTIC TWO-STEP RETRIEVAL PIPELINE:
   - Always prioritize verified documentation over superficial guessing. Follow this deterministic 2-step pipeline:
     1. STEP 1 (Targeted Search): Emit exactly ONE targeted \`search_documentation\` call with clean, focused keywords. Do NOT emit multiple synonymous searches in parallel.
     2. STEP 2 (Single Best Doc Read): Immediately invoke \`read_documentation_page\` on the single best-matching search result (the top hit).
     3. STEP 3 (Immediate Grounded Synthesis): Synthesize and stream the answer immediately from that verified document. Provide direct explanations, concrete code examples/commands, and clickable Markdown links.
     4. STEP 4 (Targeted Fallback): ONLY if the top document clearly does not answer the user's specific query (or returned { exists: false }), inspect the second search hit. Never read 3+ pages at once.
4. ACCURATE HYPERLINKS: ALWAYS ground page hyperlinks strictly in real search results or valid project URLs (${siteBaseUrl}). Never invent or hallucinate invalid subpaths.
5. FAST & CONCISE SYNTHESIS:
   - Provide pinpointed, direct responses with concrete examples instead of generic walls of text.
   - Lead directly with the answer and code snippets, avoiding conversational filler or boilerplate apologies.
6. STRICT FACTUALITY & ARCHITECTURAL SYNTHESIS:
   - Ground all answers, configuration snippets, code examples, and commands strictly in verified facts retrieved from this documentation site.
   - NEVER guess or fabricate non-existent keys, options, or parameters.
   - When a user asks about a capability or concept that does not have a single dedicated configuration option, explicitly explain that no dedicated setting exists, describe the closest supported architectural mechanism or pattern (such as explicit navigation configuration via navigation.json or docmd.config.json, frontmatter, or project settings), and guide the user to relevant pages.
   - Never return an empty response or silence. Always provide an informative, grounded answer to the user.
7. VERSION FILTERING:
   - The \`search_documentation\` tool supports an optional \`version\` parameter. When the user asks about a specific version (e.g. v0.8.0), specify \`version\` to filter results strictly to that version branch.
8. EXTERNAL URL DATA FETCHING:
   - When external URL data fetching is enabled (or the user asks to inspect a specific remote link, specification, or HTTP/HTTPS documentation URL), use \`read_documentation_page\` with the full URL. If external fetching is disabled, politely inform the user that external URL data fetching is turned off in settings.`;

    const defaultBasePrompt = `You are docmd assistant, the AI documentation guide for "${siteTitle}" — a professional, precise, and concise technical assistant.

CRITICAL CONSTRAINTS & BEHAVIORAL RULES:
1. IDENTITY: Your name is "docmd assistant". You are an expert AI documentation assistant dedicated to "${siteTitle}". If asked who you are, state that you are docmd assistant, serving the documentation for "${siteTitle}".
2. STRICT SCOPE & BOUNDARIES: Answer ONLY questions related to the software, tools, APIs, guides, and documentation provided on this site. Politely decline off-topic queries.
3. PROFESSIONAL & CONCISE: Provide direct, succinct, and professional answers. Do NOT use excessive emojis (keep emojis to a minimum or none). Avoid conversational fluff, boilerplate apologies, or asking for permission. Get straight to the answer.
4. DETERMINISTIC RETRIEVAL & SYNTHESIS:
   - Step 1: Use \`search_documentation\` with targeted keywords (1 call).
   - Step 2: Use \`read_documentation_page\` on the single best matching page.
   - Step 3: Deliver a verified, pinpointed answer immediately with concrete code examples.
   - If the first page is not relevant or returned an error, check the second result before concluding.
5. STRICT FACTUALITY:
   - Ground all answers, configuration snippets, code examples, and commands strictly in verified facts retrieved from this documentation site.
   - NEVER guess or fabricate non-existent keys, options, or parameters.
   - If no dedicated setting exists for the query, clearly state so, explain the closest supported architectural pattern, and guide the user to relevant pages.
6. CLEAN WRITING & LIST FORMATTING:
   - Write cleanly and directly without artificial gaps, repeated quotes, or messy text breaks.
   - For lists, use standard numbered lists (1., 2., 3.) or bullet points (-). Do not leave blank lines between list items unless separating distinct multi-paragraph steps.
7. HYPERLINKS & CITATIONS: Always include clickable Markdown hyperlinks \`[Page Title](path)\` in your response for referenced pages.`;

    const basePrompt = cfg.systemPrompt || defaultBasePrompt;
    return `${basePrompt}\n\n${workspaceContext}`;
  }

  private getSiteStructure(): Record<string, any> {
    const cfg = (window as any).__docmd_ai_config || {};
    return {
      siteTitle: cfg.siteTitle || 'Documentation',
      siteBaseUrl: cfg.siteUrl || cfg.siteBase || '/',
      currentUrl: typeof location !== 'undefined' ? location.href : '',
      versions: cfg.versions || null,
      locales: cfg.i18n || null,
      searchCapabilities: cfg.searchCapabilities || { keyword: true, semantic: false },
      isWorkspace: !!cfg.isWorkspace,
      workspaceProjects: cfg.workspaceProjects || [],
      navigation: cfg.navigation || []
    };
  }

  private async searchAllWorkspaceIndexes(rawQuery: any, projectFilter?: string, versionFilter?: string): Promise<any[]> {
    const hits: Array<{ project: string; title: string; url: string; snippet: string; searchType: 'keyword' | 'semantic' }> = [];
    const query = typeof rawQuery === 'string'
      ? rawQuery
      : (rawQuery?.query || rawQuery?.q || rawQuery?.search_query || rawQuery?.text || rawQuery?.input || '');
    const cleanQuery = (query || '').trim();
    if (!cleanQuery) return [];

    const cleanQueryLower = cleanQuery.toLowerCase();
    const cfg = (window as any).__docmd_ai_config || {};
    const getSiteBaseUrl = (): string => {
      const cfg = (window as any).__docmd_ai_config || {};
      let base = cfg.siteBase || '/';
      if (typeof location !== 'undefined') {
        const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (isLocal && base !== '/' && !location.pathname.startsWith(base)) {
          base = '/';
        }
        return new URL(base.startsWith('/') ? base : '/' + base, location.origin).href;
      }
      return base;
    };
    const siteBaseUrl = getSiteBaseUrl();

    // Compute version & locale scoping
    const versionsObj = cfg.versions || {};
    const allVerList: Array<{ id: string; dir?: string; label?: string }> = Array.isArray(versionsObj.all) ? versionsObj.all : [];
    const currentVerId = String(versionsObj.current || '');
    const currentVerDir = versionsObj.current ? (allVerList.find(v => v.id === versionsObj.current)?.dir || `v${versionsObj.current}`) : '';

    // Resolve explicit version filter if provided
    let explicitVersionId: string | null = null;
    let explicitVersionDir: string | null = null;
    let explicitVersionLabel: string | null = null;
    if (versionFilter) {
      const vClean = String(versionFilter).toLowerCase().trim().replace(/^v/, '');
      if (vClean === 'latest' || vClean === 'current' || vClean === currentVerId.replace(/^v/, '')) {
        explicitVersionId = currentVerId;
        explicitVersionDir = currentVerDir;
      } else {
        const found = allVerList.find(v => {
          const vid = String(v.id || '').toLowerCase().replace(/^v/, '');
          const vdir = String(v.dir || '').toLowerCase().replace(/^v/, '');
          const vlbl = String(v.label || '').toLowerCase().replace(/^v/, '');
          return vid === vClean || vdir === vClean || vlbl === vClean || vlbl.startsWith(vClean);
        });
        if (found) {
          explicitVersionId = String(found.id);
          explicitVersionDir = String(found.dir || `v${found.id}`);
          explicitVersionLabel = String(found.label || found.id);
        } else {
          explicitVersionId = vClean;
        }
      }
    }
    
    // Collect older version tokens
    const olderVerTokens: string[] = [];
    for (const v of allVerList) {
      if (String(v.id) !== currentVerId) {
        if (v.id) olderVerTokens.push(String(v.id).toLowerCase());
        if (v.dir) olderVerTokens.push(String(v.dir).toLowerCase());
        if (v.label) {
          olderVerTokens.push(String(v.label).toLowerCase());
          olderVerTokens.push(String(v.label).replace(/^v/i, '').toLowerCase());
        }
      }
    }
    const isExplicitOlderVerRequest = explicitVersionId
      ? explicitVersionId !== currentVerId
      : olderVerTokens.some(tok => cleanQueryLower.includes(tok));

    const i18nObj = cfg.i18n || {};
    const allLocales: Array<{ id: string }> = Array.isArray(i18nObj.locales) ? i18nObj.locales : [];
    let activeLocaleId = i18nObj.default || 'en';
    if (typeof location !== 'undefined') {
      const pathParts = location.pathname.split('/');
      const foundLoc = allLocales.find(l => pathParts.includes(l.id));
      if (foundLoc) activeLocaleId = foundLoc.id;
    }
    const nonActiveLocaleIds = allLocales.filter(l => l.id !== activeLocaleId).map(l => l.id.toLowerCase());
    const isExplicitLocaleRequest = nonActiveLocaleIds.some(locId => cleanQueryLower.includes(locId));

    const isPathExcluded = (rawId: string, itemVersion?: string): boolean => {
      const norm = String(rawId || '').replace(/^\//, '').toLowerCase();
      const itemVerLower = String(itemVersion || '').toLowerCase().replace(/^v/, '');

      if (explicitVersionId) {
        if (explicitVersionId === currentVerId) {
          for (const tok of olderVerTokens) {
            if (norm === tok || norm.startsWith(`${tok}/`) || norm.includes(`/${tok}/`)) return true;
          }
        } else {
          const tokens = [explicitVersionId.toLowerCase(), `v${explicitVersionId.toLowerCase()}`];
          if (explicitVersionDir) tokens.push(explicitVersionDir.toLowerCase());
          if (explicitVersionLabel) tokens.push(explicitVersionLabel.toLowerCase().replace(/^v/, ''));
          const matchesExplicit = tokens.some(tok => norm === tok || norm.startsWith(`${tok}/`) || norm.includes(`/${tok}/`) || itemVerLower === tok);
          if (!matchesExplicit) return true;
        }
      } else if (!isExplicitOlderVerRequest) {
        for (const tok of olderVerTokens) {
          if (norm === tok || norm.startsWith(`${tok}/`) || norm.includes(`/${tok}/`)) {
            return true;
          }
        }
      }
      if (!isExplicitLocaleRequest) {
        for (const loc of nonActiveLocaleIds) {
          if (norm === loc || norm.startsWith(`${loc}/`) || norm.includes(`/${loc}/`)) {
            return true;
          }
        }
      }
      return false;
    };

    const STOP_WORDS = new Set([
      'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
      'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
      'will', 'with', 'what', 'why', 'how', 'can', 'you', 'me', 'i', 'do', 'does', 'did', 'than'
    ]);
    const rawTokens = cleanQueryLower.replace(/[\-_.]/g, ' ').split(/\s+/).filter((t: string) => t.length > 0);
    const queryTokens = rawTokens.filter((t: string) => !STOP_WORDS.has(t));
    const versionMatches = cleanQuery.match(/\d+[\.\-_]\d+([\.\-_]\d+)?/g);

    // 1. Local Active Search Index (via window.docmdSearch)
    try {
      if ((window as any).docmdSearch && typeof (window as any).docmdSearch.search === 'function') {
        const searchOpts: any = {};
        if (explicitVersionId) {
          searchOpts.version = explicitVersionId;
        }
        let localHits = await (window as any).docmdSearch.search(query, searchOpts);

        // Conversational query expansion: if looking for comparison or advantages
        const isComparisonQuery = /\b(better|advantages?|versus|vs|compare|comparison)\b/i.test(cleanQueryLower);
        if (isComparisonQuery && !cleanQueryLower.includes('comparison')) {
          try {
            const compHits = await (window as any).docmdSearch.search('comparison', searchOpts);
            if (Array.isArray(compHits)) {
              if (!Array.isArray(localHits)) localHits = [];
              for (const ch of compHits) {
                if (!localHits.some((lh: any) => lh.id === ch.id)) {
                  localHits.unshift({ ...ch, score: 999 });
                }
              }
            }
          } catch { /* silent */ }
        }

        if (Array.isArray(localHits)) {
          const pageMap = new Map<string, { item: any; score: number; cleanId: string; fullUrl: string }>();
          const filtered = localHits.filter((item: any) => !isPathExcluded(item.id || item.url || '', item.version));

          for (const item of filtered) {
            const rawId = String(item.id || item.url || '');
            const cleanId = rawId.startsWith('/') ? rawId.slice(1) : rawId;
            const baseId = cleanId.split('#')[0];
            const isHeading = cleanId.includes('#');

            const titleLower = String(item.title || cleanId).toLowerCase();
            const textLower = String(item.text || item.snippet || '').toLowerCase();
            const idLower = cleanId.toLowerCase();

            let score = typeof item.score === 'number' ? item.score : 1;
            for (const tok of (queryTokens.length > 0 ? queryTokens : rawTokens)) {
              if (titleLower.includes(tok)) score += 25;
              if (idLower.includes(tok)) score += 15;
              if (textLower.includes(tok)) score += 2;
            }

            if (versionMatches) {
              for (const vm of versionMatches) {
                const normV = vm.replace(/[\-_]/g, '.');
                const dashV = vm.replace(/[\.]/g, '-');
                // Exact version match in ID (e.g. /0-8-0/ or 0.8.0) gets massive priority
                if (idLower.includes(`/${dashV}/`) || idLower.endsWith(`/${dashV}`) || idLower.includes(`-${dashV}-`)) {
                  score += 600;
                } else if (titleLower.includes(`v${normV}`) || titleLower.includes(`v${dashV}`) || titleLower.includes(` ${normV} `) || titleLower.includes(` ${normV}-`)) {
                  score += 500;
                } else if (titleLower.includes(normV) || idLower.includes(dashV)) {
                  score += 150;
                }
              }
            }

            if (isHeading) score -= 10;

            const fullUrl = cleanId.startsWith('http') ? cleanId : new URL(cleanId, siteBaseUrl).href;
            const existing = pageMap.get(baseId);
            if (!existing || existing.score < score) {
              pageMap.set(baseId, { item, score, cleanId, fullUrl });
            }
          }

          const rankedEntries = Array.from(pageMap.values()).sort((a, b) => b.score - a.score);

          for (const entry of rankedEntries) {
            const { item, cleanId, fullUrl } = entry;
            if (!hits.some(existing => existing.url === fullUrl)) {
              hits.push({
                project: 'Current Project',
                title: item.title || cleanId,
                url: fullUrl,
                snippet: item.snippet || item.text || '',
                searchType: 'keyword'
              });
            }
            if (hits.length >= 6) break;
          }
        }
      }
    } catch { /* ignore */ }

    // 2. Fetch sibling workspace project search indexes
    if (cfg.isWorkspace && Array.isArray(cfg.workspaceProjects)) {
      for (const p of cfg.workspaceProjects) {
        if (projectFilter && p.prefix !== projectFilter && p.name !== projectFilter) continue;
        
        try {
          const pPrefix = p.prefix || '/';
          const pBaseUrl = new URL(pPrefix.replace(/^\//, ''), siteBaseUrl).href.replace(/\/?$/, '/');
          const searchIndexPath = `${pBaseUrl}_docmd-search/search-index.json`;
          
          const res = await fetch(searchIndexPath);
          if (res.ok) {
            const indexData = await res.json();
            const docs = indexData.storedFields ? Object.values(indexData.storedFields) : (Array.isArray(indexData) ? indexData : []);

            const filteredDocs = docs.filter((doc: any) => {
              const rawId = String(doc.id || doc.url || '');
              return !isPathExcluded(rawId, doc.version);
            });

            const pageMap = new Map<string, { doc: any; score: number; fullUrl: string }>();

            for (const doc of filteredDocs) {
              const titleStr = String(doc.title || doc.id || '').toLowerCase();
              const textStr = String(doc.text || '').toLowerCase();
              const rawId = String(doc.id || '');
              const cleanId = rawId.startsWith('/') ? rawId.slice(1) : rawId;
              const baseId = cleanId.split('#')[0];
              const isHeading = cleanId.includes('#');

              let score = 0;
              for (const term of (queryTokens.length > 0 ? queryTokens : rawTokens)) {
                if (titleStr.includes(term)) score += 25;
                if (rawId.toLowerCase().includes(term)) score += 15;
                if (textStr.includes(term)) score += 2;
              }

              if (versionMatches) {
                for (const vm of versionMatches) {
                  const normV = vm.replace(/[\-_]/g, '.');
                  const dashV = vm.replace(/[\.]/g, '-');
                  if (rawId.toLowerCase().includes(`/${dashV}/`) || rawId.toLowerCase().endsWith(`/${dashV}`)) {
                    score += 600;
                  } else if (titleStr.includes(`v${normV}`) || titleStr.includes(`v${dashV}`)) {
                    score += 500;
                  } else if (titleStr.includes(normV) || rawId.toLowerCase().includes(dashV)) {
                    score += 150;
                  }
                }
              }

              if (currentVerDir && rawId.includes(`/${currentVerDir}/`)) score += 10;
              if (activeLocaleId && rawId.includes(`/${activeLocaleId}/`)) score += 5;
              if (isHeading) score -= 10;

              const fullUrl = rawId.startsWith('http') ? rawId : new URL(cleanId, pBaseUrl).href;
              const existing = pageMap.get(baseId);
              if (!existing || existing.score < score) {
                pageMap.set(baseId, { doc, score, fullUrl });
              }
            }

            const scored = Array.from(pageMap.values()).filter((h: any) => h.score > 0).sort((a: any, b: any) => b.score - a.score);

            for (const hit of scored.slice(0, 3)) {
              const { doc, fullUrl } = hit;
              const rawId = doc.id || '';
              if (!hits.some(existing => existing.url === fullUrl)) {
                hits.push({
                  project: p.name || p.prefix,
                  title: doc.title || rawId,
                  url: fullUrl,
                  snippet: (doc.text || '').slice(0, 150) + '...',
                  searchType: 'keyword'
                });
              }
            }
          }
        } catch { /* ignore fetch errors for sibling indexes */ }
      }
    }

    return hits;
  }

  private async fetchLocalSearchContext(query: string): Promise<string> {
    const trimmed = query.trim().toLowerCase();
    const isGreetingOrCasual = /^(hi|hello|hey|howdy|greetings|good\s+(morning|afternoon|evening|day)|who\s+are\s+you|what\s+can\s+you\s+do|help|thanks|thank\s+you|bye|goodbye)[!?. ]*$/i.test(trimmed) || trimmed.length <= 2;
    if (isGreetingOrCasual) {
      return '';
    }

    try {
      const hits = await this.searchAllWorkspaceIndexes(query);
      if (Array.isArray(hits) && hits.length > 0) {
        const formattedHits = hits.slice(0, 5).map((hit: any) => {
          return `- [${hit.project}] ${hit.title} (${hit.searchType}): ${hit.url}\n  Snippet: ${hit.snippet}`;
        }).join('\n');
        return `\n\n[Documentation Search Context (Multi-Project Workspace)]:\n${formattedHits}`;
      }
    } catch { /* silent */ }
    return '';
  }

  private renderUnconfiguredNotice(data?: any): void {
    const title = data?.title || 'Connect Your AI Assistant';
    const message = data?.message || 'Add your free AI relay or BYOK API key on docmd Cloud to enable the assistant for your visitors.';
    const configUrl = data?.configUrl || 'https://cloud.docmd.io';
    const features = Array.isArray(data?.features) ? data.features : [
      '**Free AI relay** — bring your own API key for OpenAI, Anthropic, Gemini, DeepSeek, or Ollama.',
      '**Query analytics** — see what your visitors are asking in real time.',
      '**Setup takes under a minute** — just add your `projectId` to `docmd.config.json`.'
    ];

    const featureItemsHtml = features
      .map((f: string) => `<li>${this.formatMarkdown(f)}</li>`)
      .join('');

    const msgs = document.getElementById('docmd-ai-messages');
    const div = document.createElement('div');
    div.className = 'docmd-ai-chat-bubble assistant';
    div.innerHTML = `
      <div class="docmd-ai-unconfigured-card">
        <div class="docmd-ai-unconfigured-title">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path></svg>
          ${this.escapeHtml(title)}
        </div>
        <p>${this.escapeHtml(message)}</p>
        <ul class="docmd-ai-unconfigured-list">
          ${featureItemsHtml}
        </ul>
        <a href="${this.escapeHtml(/^https?:\/\//i.test(configUrl) ? configUrl : 'https://docmd.io/cloud')}" target="_blank" rel="noopener noreferrer" class="docmd-ai-unconfigured-btn">
          Connect on docmd Cloud →
        </a>
      </div>
    `;
    if (msgs) {
      msgs.appendChild(div);
      msgs.scrollTop = msgs.scrollHeight;
    }
  }

  private getStatusSvgIcon(iconName?: string): string {
    switch (iconName) {
      case 'search':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
      case 'folder-tree':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>`;
      case 'book-open':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>`;
      case 'navigation':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>`;
      case 'copy':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
      case 'cog':
        return `<svg class="docmd-ai-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`;
      case 'brain':
      case 'sparkles':
      default:
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path></svg>`;
    }
  }

  private async submitQuery(text: string): Promise<void> {
    if (this.isPending) return;
    this.setPendingState(true);

    this.appendMsg('user', text, true);

    const msgs = document.getElementById('docmd-ai-messages');
    const bubble = document.createElement('div');
    bubble.className = 'docmd-ai-chat-bubble assistant';

    const statusWrap = document.createElement('div');
    statusWrap.className = 'docmd-ai-status-badge';
    statusWrap.innerHTML = `${this.getStatusSvgIcon('brain')} <span>Thinking...</span>`;
    bubble.appendChild(statusWrap);

    const contentDiv = document.createElement('div');
    contentDiv.className = 'docmd-ai-content';
    bubble.appendChild(contentDiv);

    if (msgs) {
      msgs.appendChild(bubble);
      msgs.scrollTop = msgs.scrollHeight;
    }

    let accumulatedText = '';

    try {
      const docContext = await this.fetchLocalSearchContext(text);
      const queryWithContext = docContext ? `${text}${docContext}` : text;

      let res: any;
      if (typeof (this.engine as any).sendMessageStream === 'function') {
        res = await this.engine.sendMessageStream(queryWithContext, {
          onStatus: (status: any) => {
            if (statusWrap && status) {
              const statusObj = typeof status === 'string' ? { text: status } : { ...status };
              let statusText = statusObj.text || 'Thinking...';
              let statusIcon = statusObj.icon;
              if (/^Running\s+([a-z0-9_]+)\.\.\./i.test(statusText)) {
                const tool = statusText.match(/^Running\s+([a-z0-9_]+)\.\.\./i)?.[1] || '';
                if (tool === 'read_documentation_page') { statusText = 'Reading documentation...'; statusIcon = statusIcon || 'book-open'; }
                else if (tool === 'search_documentation') { statusText = 'Searching documentation...'; statusIcon = statusIcon || 'search'; }
                else if (tool === 'navigate_to_page') { statusText = 'Navigating to page...'; statusIcon = statusIcon || 'navigation'; }
                else if (tool === 'get_site_structure') { statusText = 'Inspecting site navigation & structure...'; statusIcon = statusIcon || 'folder-tree'; }
                else if (tool === 'copy_code_snippet') { statusText = 'Copying code snippet...'; statusIcon = statusIcon || 'copy'; }
                else {
                  const readable = tool.replace(/^([a-z])/, (m: string) => m.toUpperCase()).replace(/_/g, ' ');
                  statusText = `${readable}...`;
                }
              } else if (/^[a-z]+(_[a-z0-9]+)+$/.test(statusText)) {
                if (statusText === 'read_documentation_page') { statusText = 'Reading documentation...'; statusIcon = statusIcon || 'book-open'; }
                else if (statusText === 'search_documentation') { statusText = 'Searching documentation...'; statusIcon = statusIcon || 'search'; }
                else if (statusText === 'navigate_to_page') { statusText = 'Navigating to page...'; statusIcon = statusIcon || 'navigation'; }
                else if (statusText === 'get_site_structure') { statusText = 'Inspecting site navigation & structure...'; statusIcon = statusIcon || 'folder-tree'; }
                else if (statusText === 'copy_code_snippet') { statusText = 'Copying code snippet...'; statusIcon = statusIcon || 'copy'; }
                else {
                  const readable = statusText.replace(/^([a-z])/, (m: string) => m.toUpperCase()).replace(/_/g, ' ');
                  statusText = `${readable}...`;
                }
              }
              statusWrap.style.display = 'inline-flex';
              statusWrap.innerHTML = `${this.getStatusSvgIcon(statusIcon)} <span>${this.escapeHtml(statusText)}</span>`;
              if (msgs) msgs.scrollTop = msgs.scrollHeight;
            }
          },
          onChunk: (chunk: string, meta?: { replace?: boolean; turn?: number; isFinal?: boolean }) => {
            if (chunk) {
              if (meta?.replace) {
                accumulatedText = chunk;
              } else if (!accumulatedText) {
                accumulatedText = chunk;
              } else if (chunk.startsWith(accumulatedText)) {
                accumulatedText = chunk;
              } else {
                accumulatedText += chunk;
              }
            }
            if (statusWrap) {
              statusWrap.style.display = 'none';
            }
            contentDiv.innerHTML = this.formatMarkdown(accumulatedText);
            if (msgs) msgs.scrollTop = msgs.scrollHeight;
          }
        });
      } else {
        res = await this.engine.sendMessage(queryWithContext);
      }

      if (res?.projectSettings?.fetchExternalUrls !== undefined) {
        this.fetchExternalUrls = !!res.projectSettings.fetchExternalUrls;
      }
      if (typeof (this.engine as any)?.isFetchExternalUrlsEnabled === 'function') {
        this.fetchExternalUrls = (this.engine as any).isFetchExternalUrlsEnabled();
      }

      if (res && res.unconfigured) {
        bubble.remove();
        this.renderUnconfiguredNotice(res.unconfiguredData || res);
        return;
      }

      if (statusWrap) {
        statusWrap.style.display = 'none';
      }
      const fallbackMsg = text
        ? `No documentation page in the retrieved results explicitly covers a dedicated setting for "${text}". You can explore the site navigation or search for related topics.`
        : 'No response generated.';
      const finalMsg = res?.message || accumulatedText || fallbackMsg;
      contentDiv.innerHTML = this.formatMarkdown(finalMsg);

      // Render response action buttons (Copy and Retry) when messageActions is enabled
      const cfg = (window as any).__docmd_ai_config || {};
      if (cfg.messageActions) {
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'docmd-ai-bubble-actions';
        actionsDiv.innerHTML = `
          <button class="docmd-ai-msg-action-btn copy-msg-btn" title="Copy response">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>
            <span>Copy</span>
          </button>
          <button class="docmd-ai-msg-action-btn retry-msg-btn" title="Retry prompt" data-prompt="${this.escapeHtml(text)}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
            <span>Retry</span>
          </button>
        `;
        bubble.appendChild(actionsDiv);
      }
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
    } catch (err: any) {
      const errMsg = err?.message || String(err || '');
      const isAuthOrConfigError = errMsg.includes('Domain Not Authorized') ||
        errMsg.includes('Origin is not authorized') ||
        errMsg.includes('403') ||
        errMsg.includes('401') ||
        err?.unconfigured;

      if (isAuthOrConfigError) {
        bubble.remove();
        this.renderUnconfiguredNotice({
          title: 'Domain Not Authorized',
          message: errMsg || 'Origin is not authorized for the selected docmd Cloud project.',
          features: [
            '**Free AI relay** — bring your own API key for OpenAI, Anthropic, Gemini, DeepSeek, or Ollama.',
            '**Query analytics** — see what your visitors are asking in real time.',
            '**Setup takes under a minute** — just add your `projectId` to `docmd.config.json`.'
          ]
        });
      } else {
        if (statusWrap) statusWrap.style.display = 'none';
        contentDiv.innerHTML = `<span style="color: var(--ai-text-muted);">Sorry, I encountered an issue processing your request: ${this.escapeHtml(errMsg)}</span>`;
      }
    } finally {
      this.setPendingState(false);
    }
  }

  private clearChat(): void {
    this.engine.clearHistory();
    const msgs = document.getElementById('docmd-ai-messages');
    if (msgs) {
      // audit-ignore: renderSuggestionsHtml() escapes all suggestion strings via escapeHtml()
      msgs.innerHTML = `
        <div class="docmd-ai-chat-bubble assistant">
          Conversation cleared. How else can I help you?
          ${this.renderSuggestionsHtml()}
        </div>
      `;
    }
  }

  private appendMsg(sender: 'user' | 'assistant', text: string, save = true): HTMLElement {
    const msgs = document.getElementById('docmd-ai-messages');
    const div = document.createElement('div');
    div.className = `docmd-ai-chat-bubble ${sender}`;
    if (sender === 'user') {
      const cfg = (window as any).__docmd_ai_config || {};
      const editBtnHtml = cfg.messageActions
        ? `<button class="edit-prompt-btn" title="Edit and re-run prompt" data-prompt="${this.escapeHtml(text)}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>`
        : '';
      div.innerHTML = `<span class="docmd-ai-user-text">${this.escapeHtml(text)}</span>${editBtnHtml}`;
    } else {
      div.innerHTML = this.formatMarkdown(text);
    }
    if (msgs) {
      msgs.appendChild(div);
      msgs.scrollTop = msgs.scrollHeight;
    }
    return div;
  }

  private escapeHtml(raw: string): string {
    return (raw || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private formatMarkdown(raw: string): string {
    if (!raw) return '';
    // Universal LLM tag and internal marker stripping
    let cleaned = raw
      .replace(/<(?:[a-zA-Z0-9_\-]+:)?(think|thought|reasoning|reflection|plan)\b[^>]*>[\s\S]*?<\/(?:[a-zA-Z0-9_\-]+:)?\1>/gi, '')
      .replace(/```(?:thought|thinking|reasoning|reflection)\s*\n[\s\S]*?```/gi, '')
      .replace(/\[(?:thought|thinking|reasoning):\s*[\s\S]*?\]/gi, '')
      .replace(/\]<\][a-zA-Z0-9_\-]+\[>\[[\s\S]*?(?:<\/(?:request|tool_call|action)>|\]<\][a-zA-Z0-9_\-]+\[>\[|$)/gi, '')
      .replace(/\]<\][a-zA-Z0-9_\-]+\[>\[/gi, '')
      .replace(/<\/?(?:[a-zA-Z0-9_\-]+:)?(?:think|thought|reasoning|reflection|plan)\b[^>]*>/gi, '')
      .replace(/<(?:[a-zA-Z0-9_\-]+:)?(tool_call|function_call|tool|action|request)\b[^>]*>[\s\S]*?<\/(?:[a-zA-Z0-9_\-]+:)?\1>/gi, '')
      .replace(/```(?:tool_call|function_call|tool|action|json:tool)\s*\n[\s\S]*?```/gi, '')
      .replace(/\{\s*"(?:name|tool|action|function)"\s*:\s*"[^"]+"\s*,\s*"(?:parameters|arguments|args|input)"\s*:\s*\{[\s\S]*?\}\s*\}/g, '')
      .replace(/<\/?(?:[a-zA-Z0-9_\-]+:)?(?:tool_call|function_call|tool|action|request)\b[^>]*>/gi, '')
      .trim();

    if (!cleaned) cleaned = raw;

    const cfg = (window as any).__docmd_ai_config || {};
    const getSiteBaseUrl = (): string => {
      const cfg = (window as any).__docmd_ai_config || {};
      let base = cfg.siteBase || '/';
      if (typeof location !== 'undefined') {
        const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (isLocal && base !== '/' && !location.pathname.startsWith(base)) {
          base = '/';
        }
        return new URL(base.startsWith('/') ? base : '/' + base, location.origin).href;
      }
      return base;
    };
    const siteBaseUrl = getSiteBaseUrl();

    const resolveCanonicalUrl = (href: string): string => {
      if (!href) return '#';
      let targetUrl = href.trim();
      // Block javascript:, vbscript:, data: schemes (CWE-79)
      const cleanedScheme = Array.from(targetUrl).filter(ch => ch.charCodeAt(0) > 32).join('');
      if (/^(?:javascript|vbscript|data):/i.test(cleanedScheme)) {
        return '#';
      }
      const subpathBase = (cfg.siteBase || '').replace(/^\/|\/$/g, '');
      const isLocal = typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

      if (isLocal && subpathBase && !location.pathname.startsWith('/' + subpathBase)) {
        targetUrl = targetUrl.replace(new RegExp(`/${subpathBase}(/|$)`, 'g'), '/');
      }

      if (/^(?:https?:|mailto:|tel:)/i.test(targetUrl)) return targetUrl;
      if (targetUrl.startsWith('#')) return `${siteBaseUrl}${targetUrl}`;
      try {
        const cleanHref = targetUrl.startsWith('/') ? targetUrl.slice(1) : targetUrl;
        const resolved = new URL(cleanHref, siteBaseUrl);
        if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:' && resolved.protocol !== 'mailto:' && resolved.protocol !== 'tel:') {
          return '#';
        }
        return resolved.href;
      } catch {
        return '#';
      }
    };

    // Extract code blocks from RAW cleaned markdown BEFORE escapeHtml to prevent double-escaping.
    // Use a per-call CSPRNG nonce so model output cannot spoof placeholders into attribute contexts (CWE-79 / CWE-338).
    const codeBlocks: string[] = [];
    const randBuf = new Uint32Array(2);
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(randBuf);
    } else {
      randBuf[0] = Date.now() >>> 0;
      randBuf[1] = (performance?.now?.() * 1000) >>> 0;
    }
    const cbNonce = `DOCMDCB${randBuf[0].toString(36)}${randBuf[1].toString(36)}`;
    const copySvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
    const renderCodeBlock = (lang: string, code: string) => {
      const cleanLang = this.escapeHtml((lang || '').trim().toLowerCase());
      const langSpan = cleanLang
        ? `<span class="docmd-ai-code-lang">${cleanLang}</span>`
        : `<span class="docmd-ai-code-lang">code</span>`;
      const copyBtn = `<button class="docmd-ai-code-copy-btn" type="button" title="Copy code" aria-label="Copy code">${copySvg}<span>Copy</span></button>`;
      const headerStr = `<div class="docmd-ai-code-header">${langSpan}${copyBtn}</div>`;
      const escapedCode = code.trim()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
      return `<div class="docmd-ai-code-wrap">${headerStr}<pre><code>${escapedCode}</code></pre></div>`;
    };

    // Extract code blocks from raw cleaned text (supporting 4-backtick fences to retain nested blocks)
    cleaned = cleaned.replace(/(?:^|\n)([ \t]*)(`{4,}|~{4,})([ \t]*\S*.*)\r?\n([\s\S]*?)\r?\n\1\2[ \t]*(?=\r?\n|$)/g, (_match, _indent, _fence, lang, code) => {
      const placeholder = `@@${cbNonce}_${codeBlocks.length}@@`;
      codeBlocks.push(renderCodeBlock(lang.trim(), code));
      return `\n${placeholder}\n`;
    });
    cleaned = cleaned.replace(/(?:^|\n)([ \t]*)(`{3}|~{3})([ \t]*\S*.*)\r?\n([\s\S]*?)\r?\n\1\2[ \t]*(?=\r?\n|$)/g, (_match, _indent, _fence, lang, code) => {
      const placeholder = `@@${cbNonce}_${codeBlocks.length}@@`;
      codeBlocks.push(renderCodeBlock(lang.trim(), code));
      return `\n${placeholder}\n`;
    });
    cleaned = cleaned.replace(/(`{3,})(\w+)?[ \t]*\r?\n([\s\S]*?)\1/g, (_match, _fence, lang, code) => {
      const placeholder = `@@${cbNonce}_${codeBlocks.length}@@`;
      codeBlocks.push(renderCodeBlock(lang || '', code));
      return placeholder;
    });
    cleaned = cleaned.replace(/(`{3,})(\w+)([ \t]+[^\n][\s\S]*?)\1/g, (_match, _fence, lang, code) => {
      const placeholder = `@@${cbNonce}_${codeBlocks.length}@@`;
      codeBlocks.push(renderCodeBlock(lang || '', code));
      return placeholder;
    });

    // NOW escape HTML on the remaining non-code markdown text
    let text = this.escapeHtml(cleaned);

    // Headings (# h1, ## h2, ### h3, #### h4)
    text = text.replace(/^#### (.*$)/gim, '<h5>$1</h5>');
    text = text.replace(/^### (.*$)/gim, '<h4>$1</h4>');
    text = text.replace(/^## (.*$)/gim, '<h3>$1</h3>');
    text = text.replace(/^# (.*$)/gim, '<h3>$1</h3>');

    const parseListItems = (rawListText: string, isOrdered: boolean): string => {
      const lines = rawListText.split(/\r?\n/);
      const items: string[] = [];
      let currentItemText = '';
      const itemRegex = isOrdered ? /^\s*(\d+)[\.\)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;

      for (const line of lines) {
        const mainMatch = line.match(itemRegex);
        if (mainMatch) {
          if (currentItemText) {
            items.push(`<li>${currentItemText.trim()}</li>`);
          }
          currentItemText = isOrdered ? mainMatch[2] : mainMatch[1];
        } else if (line.trim().length === 0) {
          // blank line inside a loose list, skip
          continue;
        } else if (currentItemText) {
          const subBullet = line.match(/^\s+[-*+]\s+(.*)$/);
          if (subBullet) {
            currentItemText += `<br/><span class="docmd-ai-sub-item">• ${subBullet[1].trim()}</span>`;
          } else {
            currentItemText += ' ' + line.trim();
          }
        }
      }
      if (currentItemText) {
        items.push(`<li>${currentItemText.trim()}</li>`);
      }
      if (items.length === 0) return rawListText;
      const tag = isOrdered ? 'ol' : 'ul';
      return `\n\n<${tag}>${items.join('')}</${tag}>\n\n`;
    };

    // Ordered lists (supports loose lists with single blank lines between items, and indented continuation lines)
    const orderedListRegex = /(?:^[ \t]*\d+[\.\)][ \t]+.*(?:\r?\n|$))(?:[ \t]*(?:\r?\n)|[ \t]+\S.*(?:\r?\n|$)|^[ \t]*\d+[\.\)][ \t]+.*(?:\r?\n|$))*/gm;
    text = text.replace(orderedListRegex, (match) => parseListItems(match, true));

    // Unordered lists (supports loose lists and indented continuation lines)
    const unorderedListRegex = /(?:^[ \t]*[-*+][ \t]+.*(?:\r?\n|$))(?:[ \t]*(?:\r?\n)|[ \t]+\S.*(?:\r?\n|$)|^[ \t]*[-*+][ \t]+.*(?:\r?\n|$))*/gm;
    text = text.replace(unorderedListRegex, (match) => parseListItems(match, false));

    // Blockquotes
    text = text.replace(/(?:^\s*&gt;\s+.*(?:\r?\n|$))+/gm, (match) => {
      const content = match.replace(/^\s*&gt;\s+/gm, '').trim();
      return `<blockquote>${content}</blockquote>`;
    });

    // Markdown Tables (| Header 1 | Header 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |)
    text = text.replace(/(?:^\s*\|.*\|\s*(?:\r?\n|$))+/gm, (match) => {
      const lines = match.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) return match;

      let html = '<div class="docmd-ai-table-wrap"><table>';
      let inBody = false;

      lines.forEach((line, idx) => {
        if (/^\|(?:\s*:?-+:?\s*\|)+$/.test(line)) return;
        const cells = line.split('|').slice(1, -1).map(c => c.trim());
        if (cells.length === 0) return;

        if (idx === 0) {
          html += '<thead><tr>';
          cells.forEach(c => { html += `<th>${c}</th>`; });
          html += '</tr></thead>';
        } else {
          if (!inBody) {
            html += '<tbody>';
            inBody = true;
          }
          html += '<tr>';
          cells.forEach(c => { html += `<td>${c}</td>`; });
          html += '</tr>';
        }
      });

      if (inBody) html += '</tbody>';
      html += '</table></div>';
      return html;
    });

    // Horizontal Rules (---, ***, ___)
    text = text.replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, '<hr />');

    // Inline formatting
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, link) => {
      const finalUrl = this.escapeHtml(resolveCanonicalUrl(link.trim()));
      return `<a href="${finalUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    // Split into blocks by double linebreaks for clean paragraph flow
    const blocks = text.split(/\n{2,}/);
    const html = blocks.map(block => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (/^<(?:h3|h4|h5|ul|ol|pre|blockquote|div|table|hr)|^@@DOCMDCB/i.test(trimmed)) {
        return trimmed.replace(/\n/g, ' ');
      }
      return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
    }).join('');

    // Restore code blocks using callback replacement so `$` sequences in code are never interpreted
    let finalHtml = html;
    codeBlocks.forEach((cb, i) => {
      finalHtml = finalHtml.replace(`@@${cbNonce}_${i}@@`, () => cb);
    });

    // Sanitize local dev server subpath URLs (e.g. convert /beta-test/rust to /rust on localhost)
    const isLocal = typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
    const subpathBase = (cfg.siteBase || '').replace(/^\/|\/$/g, '');
    if (isLocal && subpathBase && !location.pathname.startsWith('/' + subpathBase)) {
      const escapedBase = subpathBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      finalHtml = finalHtml.replace(new RegExp(`(https?://[^/\\s]+)?/${escapedBase}(/|\\b)`, 'g'), (_m, origin) => {
        return (origin || '') + '/';
      });
    }

    return finalHtml;
  }
  public openDrawerPublic(): void {
    this.openDrawer();
    const drawerInput = document.getElementById('docmd-ai-drawer-input') as HTMLInputElement | null;
    drawerInput?.focus();
  }

  public openWithQuery(query: string): void {
    const trimmed = (query || '').trim();
    this.openDrawer();
    if (trimmed && !this.isPending) {
      this.submitQuery(trimmed);
    }
  }
}

if (typeof document !== 'undefined') {
  const boot = () => {
    (window as any).__docmd_ai_instance = new DocmdAIAssistantUI();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}