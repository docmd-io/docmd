/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/plugin-openapi
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

/* global performance */
(function () {
  if (window.__docmdOpenApiLoaded) return;
  window.__docmdOpenApiLoaded = true;

  function safeJsonParse(str) {
    try { return JSON.parse(str); } catch { return null; }
  }

  function isSafeHttpUrl(url) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function formatBody(text, contentType) {
    if (!text) return '(empty response body)';
    if (contentType && contentType.includes('json')) {
      const parsed = safeJsonParse(text);
      if (parsed !== null) return JSON.stringify(parsed, null, 2);
    }
    const maybeJson = safeJsonParse(text);
    if (maybeJson !== null) return JSON.stringify(maybeJson, null, 2);
    return text;
  }

  function buildRequestUrl(panel, data) {
    const baseInput = panel.querySelector('.oa-tryit-server');
    let baseUrl = (baseInput ? baseInput.value : (data.server || 'https://api.example.com')).trim();
    while (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1);
    let route = data.path || '/';

    panel.querySelectorAll('.oa-tryit-param[data-in="path"]').forEach((input) => {
      const name = input.getAttribute('data-name') || '';
      const val = (input.value || input.placeholder || `{${name}}`).trim();
      route = route.replace(new RegExp(`\\{${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g'), encodeURIComponent(val));
    });

    const queryParts = [];
    panel.querySelectorAll('.oa-tryit-param[data-in="query"]').forEach((input) => {
      const name = input.getAttribute('data-name') || '';
      const val = input.value.trim();
      if (name && val) {
        queryParts.push(`${encodeURIComponent(name)}=${encodeURIComponent(val)}`);
      }
    });

    const fullPath = route.startsWith('/') ? route : '/' + route;
    return baseUrl + fullPath + (queryParts.length ? '?' + queryParts.join('&') : '');
  }

  function renderResponseBox(outputEl, result) {
    const statusCls = result.status >= 200 && result.status < 300
      ? 'is-ok'
      : result.status >= 400 || result.status === 0
        ? 'is-err'
        : 'is-info';

    outputEl.hidden = false;
    outputEl.innerHTML = '';

    const metaBar = document.createElement('div');
    metaBar.className = 'oa-tryit-res-meta';

    const statusBadge = document.createElement('span');
    statusBadge.className = `oa-tryit-res-status ${statusCls}`;
    statusBadge.textContent = result.status ? `${result.status} ${result.statusText || ''}`.trim() : 'Network / CORS Error';
    metaBar.appendChild(statusBadge);

    if (result.modeLabel) {
      const modePill = document.createElement('span');
      modePill.className = 'oa-tryit-res-mode';
      modePill.textContent = result.modeLabel;
      metaBar.appendChild(modePill);
    }

    if (typeof result.latencyMs === 'number') {
      const timeEl = document.createElement('span');
      timeEl.className = 'oa-tryit-res-time';
      timeEl.textContent = `${result.latencyMs}ms`;
      metaBar.appendChild(timeEl);
    }

    outputEl.appendChild(metaBar);

    if (result.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'oa-tryit-res-note';
      noteEl.textContent = result.note;
      if (result.onFallbackMock) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'oa-tryit-fallback-btn';
        btn.textContent = 'Run Mock Response';
        btn.addEventListener('click', result.onFallbackMock);
        noteEl.appendChild(btn);
      }
      outputEl.appendChild(noteEl);
    }

    if (result.body !== undefined) {
      const pre = document.createElement('pre');
      pre.className = 'oa-tryit-res-body';
      const code = document.createElement('code');
      code.textContent = result.body;
      pre.appendChild(code);
      outputEl.appendChild(pre);
    }
  }

  function runMockRequest(panel, data, outputEl) {
    const mockStatus = data.mockStatus || 200;
    const mockBody = data.mockResponse !== undefined
      ? (typeof data.mockResponse === 'string' ? data.mockResponse : JSON.stringify(data.mockResponse, null, 2))
      : JSON.stringify({ ok: true, method: (data.method || 'GET').toUpperCase(), path: data.path || '/' }, null, 2);

    renderResponseBox(outputEl, {
      status: mockStatus,
      statusText: mockStatus >= 200 && mockStatus < 300 ? 'OK' : 'Response',
      modeLabel: 'Mock',
      latencyMs: 12,
      body: mockBody,
    });
  }

  async function runLiveRequest(panel, data, outputEl) {
    const url = buildRequestUrl(panel, data);
    if (!isSafeHttpUrl(url)) {
      renderResponseBox(outputEl, {
        status: 0,
        modeLabel: 'Live',
        note: 'Server URL must start with http:// or https://.',
        onFallbackMock: () => runMockRequest(panel, data, outputEl),
      });
      return;
    }

    const method = (data.method || 'GET').toUpperCase();
    const headers = {};
    const tokenInput = panel.querySelector('.oa-tryit-bearer');
    if (tokenInput && tokenInput.value.trim()) {
      headers['Authorization'] = `Bearer ${tokenInput.value.trim()}`;
    }

    panel.querySelectorAll('.oa-tryit-param[data-in="header"]').forEach((input) => {
      const name = input.getAttribute('data-name') || '';
      const val = input.value.trim();
      if (name && val) headers[name] = val;
    });

    const fetchOpts = { method, headers };
    const bodyEl = panel.querySelector('.oa-tryit-body-input');
    if (bodyEl && !['GET', 'HEAD'].includes(method)) {
      const rawBody = bodyEl.value.trim();
      if (rawBody) {
        headers['Content-Type'] = data.contentType || 'application/json';
        fetchOpts.body = rawBody;
      }
    }

    const start = performance.now();
    try {
      const res = await fetch(url, fetchOpts);
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const text = await res.text();
      const ct = res.headers.get('content-type') || '';
      renderResponseBox(outputEl, {
        status: res.status,
        statusText: res.statusText || '',
        modeLabel: 'Live',
        latencyMs,
        body: formatBody(text, ct),
      });
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      renderResponseBox(outputEl, {
        status: 0,
        modeLabel: 'Live',
        latencyMs,
        note: `Request failed (${err && err.message ? err.message : 'CORS or network blocked'}). Static sites without CORS can preview responses immediately in Mock mode.`,
        onFallbackMock: () => {
          panel.setAttribute('data-tryit-mode', 'mock');
          panel.querySelectorAll('.oa-tryit-mode-btn').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-mode') === 'mock');
          });
          runMockRequest(panel, data, outputEl);
        },
      });
    }
  }

  function hydrateOpenApiPanels() {
    document.querySelectorAll('.oa-tryit').forEach((panel) => {
      if (panel.dataset.oaHydrated === 'true') return;
      panel.dataset.oaHydrated = 'true';

      const dataScript = panel.querySelector('script.oa-tryit-data');
      const data = dataScript ? safeJsonParse(dataScript.textContent || '{}') : {};
      if (!data) return;

      const outputEl = panel.querySelector('.oa-tryit-response');
      const sendBtn = panel.querySelector('.oa-tryit-send');
      const previewUrlEl = panel.querySelector('.oa-tryit-url-preview');

      const updatePreview = () => {
        if (previewUrlEl) previewUrlEl.textContent = buildRequestUrl(panel, data);
      };

      panel.querySelectorAll('input, select, textarea').forEach((el) => {
        el.addEventListener('input', updatePreview);
        el.addEventListener('change', updatePreview);
      });
      updatePreview();

      panel.querySelectorAll('.oa-tryit-mode-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-mode') === 'live' ? 'live' : 'mock';
          panel.setAttribute('data-tryit-mode', mode);
          panel.querySelectorAll('.oa-tryit-mode-btn').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
        });
      });

      if (sendBtn && outputEl) {
        sendBtn.addEventListener('click', async () => {
          const mode = panel.getAttribute('data-tryit-mode') || 'mock';
          sendBtn.disabled = true;
          const prevLabel = sendBtn.textContent;
          sendBtn.textContent = mode === 'live' ? 'Sending...' : 'Running...';
          try {
            if (mode === 'live') {
              await runLiveRequest(panel, data, outputEl);
            } else {
              runMockRequest(panel, data, outputEl);
            }
          } finally {
            sendBtn.disabled = false;
            sendBtn.textContent = prevLabel;
          }
        });
      }
    });
  }

  // Copy endpoint path button delegation
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.oa-copy-path-btn');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const val = btn.getAttribute('data-copy-path') || '';
    if (!val) return;
    const done = () => {
      btn.classList.add('is-copied');
      const prev = btn.getAttribute('aria-label') || 'Copy endpoint';
      btn.setAttribute('aria-label', 'Copied');
      setTimeout(() => {
        btn.classList.remove('is-copied');
        btn.setAttribute('aria-label', prev);
      }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done).catch(done);
    } else {
      done();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hydrateOpenApiPanels);
  } else {
    hydrateOpenApiPanels();
  }
  document.addEventListener('docmd:page-mounted', hydrateOpenApiPanels);
})();
