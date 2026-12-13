/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/plugin-analytics
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import type { PluginDescriptor } from '@docmd/api';
import { scriptLiteral } from '@docmd/utils';

export const plugin: PluginDescriptor = {
  name: 'analytics',
  capabilities: ['head', 'body']
};

// Strict format validators prevent script injection through config values.
const GA4_ID_RE = /^G-[A-Z0-9]{6,12}$/;
const UA_ID_RE = /^UA-\d{6,12}-\d{1,3}$/;
const DOMAIN_LIST_RE = /^[a-z0-9.-]{1,253}(,[a-z0-9.-]{1,253})*$/i;
const UMAMI_ID_RE = /^[a-f0-9-]{8,64}$/i;
const CF_TOKEN_RE = /^[a-f0-9]{16,64}$/i;
const POSTHOG_KEY_RE = /^phc_[a-zA-Z0-9_-]{16,128}$/;
const FATHOM_ID_RE = /^[A-Z0-9]{6,16}$/;
const CLARITY_ID_RE = /^[a-zA-Z0-9]{6,24}$/;

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function escAttr(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch] as string);
}

export function generateScripts(config: any) {
  let headScriptsHtml = '';
  let bodyScriptsHtml = '';

  const analytics = config.plugins?.analytics || {};

  // 1. Google Analytics 4
  if (analytics.googleV4?.measurementId) {
    const id = analytics.googleV4.measurementId;
    if (!GA4_ID_RE.test(id)) {
      console.error(`[analytics] Invalid googleV4.measurementId: ${JSON.stringify(id)}. Expected format G-XXXXXXXX. Analytics script skipped.`);
    } else {
      const idLiteral = scriptLiteral(id);
      headScriptsHtml += `
    <!-- GA4 -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', ${idLiteral});
    </script>\n`;
    }
  }

  // 2. Legacy Google Universal Analytics
  if (analytics.googleUA?.trackingId) {
    const id = analytics.googleUA.trackingId;
    if (!UA_ID_RE.test(id)) {
      console.error(`[analytics] Invalid googleUA.trackingId: ${JSON.stringify(id)}. Expected format UA-XXXXXXX-Y. Analytics script skipped.`);
    } else {
      const idLiteral = scriptLiteral(id);
      headScriptsHtml += `
    <!-- UA (Legacy) -->
    <script async src="https://www.google-analytics.com/analytics.js"></script>
    <script>
      window.ga=window.ga||function(){(ga.q=ga.q||[]).push(arguments)};ga.l=+new Date;
      ga('create', ${idLiteral}, 'auto');
      ga('send', 'pageview');
    </script>\n`;
    }
  }

  // 3. Plausible Analytics (privacy-first, cookie-free)
  if (analytics.plausible?.domain) {
    const domain = String(analytics.plausible.domain).trim();
    const src = analytics.plausible.src || 'https://plausible.io/js/script.js';
    if (!DOMAIN_LIST_RE.test(domain)) {
      console.error(`[analytics] Invalid plausible.domain: ${JSON.stringify(domain)}. Analytics script skipped.`);
    } else if (!isSafeHttpsUrl(src)) {
      console.error(`[analytics] Invalid plausible.src: ${JSON.stringify(src)}. Expected https:// URL.`);
    } else {
      headScriptsHtml += `
    <!-- Plausible Analytics -->
    <script defer data-domain="${escAttr(domain)}" src="${escAttr(src)}"></script>\n`;
    }
  }

  // 4. Umami Analytics (self-hosted or cloud)
  if (analytics.umami?.websiteId) {
    const websiteId = String(analytics.umami.websiteId).trim();
    const src = analytics.umami.src || 'https://cloud.umami.is/script.js';
    const domains = analytics.umami.domains ? String(analytics.umami.domains).trim() : '';
    if (!UMAMI_ID_RE.test(websiteId)) {
      console.error(`[analytics] Invalid umami.websiteId: ${JSON.stringify(websiteId)}. Analytics script skipped.`);
    } else if (!isSafeHttpsUrl(src)) {
      console.error(`[analytics] Invalid umami.src: ${JSON.stringify(src)}. Expected https:// URL.`);
    } else {
      const domainAttr = domains && DOMAIN_LIST_RE.test(domains) ? ` data-domains="${escAttr(domains)}"` : '';
      headScriptsHtml += `
    <!-- Umami Analytics -->
    <script defer src="${escAttr(src)}" data-website-id="${escAttr(websiteId)}"${domainAttr}></script>\n`;
    }
  }

  // 5. Cloudflare Web Analytics
  if (analytics.cloudflare?.token) {
    const token = String(analytics.cloudflare.token).trim();
    if (!CF_TOKEN_RE.test(token)) {
      console.error(`[analytics] Invalid cloudflare.token: ${JSON.stringify(token)}. Analytics script skipped.`);
    } else {
      const beaconConfig = JSON.stringify({ token });
      headScriptsHtml += `
    <!-- Cloudflare Web Analytics -->
    <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="${escAttr(beaconConfig)}"></script>\n`;
    }
  }

  // 6. PostHog Product Analytics
  if (analytics.posthog?.apiKey) {
    const apiKey = String(analytics.posthog.apiKey).trim();
    const apiHost = analytics.posthog.apiHost || 'https://us.i.posthog.com';
    if (!POSTHOG_KEY_RE.test(apiKey)) {
      console.error(`[analytics] Invalid posthog.apiKey: ${JSON.stringify(apiKey)}. Expected phc_... key.`);
    } else if (!isSafeHttpsUrl(apiHost)) {
      console.error(`[analytics] Invalid posthog.apiHost: ${JSON.stringify(apiHost)}. Expected https:// URL.`);
    } else {
      headScriptsHtml += `
    <!-- PostHog -->
    <script>
      !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing reset".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
      posthog.init(${scriptLiteral(apiKey)}, { api_host: ${scriptLiteral(apiHost)}, person_profiles: 'identified_only' });
    </script>\n`;
    }
  }

  // 7. Fathom Analytics
  if (analytics.fathom?.siteId) {
    const siteId = String(analytics.fathom.siteId).trim();
    const src = analytics.fathom.src || 'https://cdn.usefathom.com/script.js';
    if (!FATHOM_ID_RE.test(siteId)) {
      console.error(`[analytics] Invalid fathom.siteId: ${JSON.stringify(siteId)}. Analytics script skipped.`);
    } else if (!isSafeHttpsUrl(src)) {
      console.error(`[analytics] Invalid fathom.src: ${JSON.stringify(src)}. Expected https:// URL.`);
    } else {
      headScriptsHtml += `
    <!-- Fathom Analytics -->
    <script src="${escAttr(src)}" data-site="${escAttr(siteId)}" defer></script>\n`;
    }
  }

  // 8. Simple Analytics
  if (analytics.simpleAnalytics === true || (analytics.simpleAnalytics && analytics.simpleAnalytics.enabled !== false)) {
    const sa = typeof analytics.simpleAnalytics === 'object' ? analytics.simpleAnalytics : {};
    const dntAttr = sa.collectDnt === true ? ' data-collect-dnt="true"' : '';
    const hostAttr = sa.hostname && DOMAIN_LIST_RE.test(String(sa.hostname).trim())
      ? ` data-hostname="${escAttr(String(sa.hostname).trim())}"`
      : '';
    headScriptsHtml += `
    <!-- Simple Analytics -->
    <script async defer src="https://scripts.simpleanalyticscdn.com/latest.js"${dntAttr}${hostAttr}></script>\n`;
  }

  // 9. Microsoft Clarity
  if (analytics.clarity?.projectId) {
    const projectId = String(analytics.clarity.projectId).trim();
    if (!CLARITY_ID_RE.test(projectId)) {
      console.error(`[analytics] Invalid clarity.projectId: ${JSON.stringify(projectId)}. Analytics script skipped.`);
    } else {
      headScriptsHtml += `
    <!-- Microsoft Clarity -->
    <script>
      (function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
      })(window,document,"clarity","script",${scriptLiteral(projectId)});
    </script>\n`;
    }
  }

  // Unified Auto-event Tagging (forwards to active provider SDKs)
  if (analytics.autoEvents !== false) {
    const trackSearch = analytics.trackSearch !== false;
    bodyScriptsHtml += `
    <script>
      (function() {
        var searchDebounceTimer;
        function trackEvent(name, props) {
          if (typeof window.gtag === 'function') {
            window.gtag('event', name, props);
          }
          if (typeof window.plausible === 'function') {
            window.plausible(name, { props: props });
          }
          if (window.umami && typeof window.umami.track === 'function') {
            window.umami.track(name, props);
          }
          if (window.posthog && typeof window.posthog.capture === 'function') {
            window.posthog.capture(name, props);
          }
        }

        document.addEventListener('click', function(e) {
          var link = e.target.closest('a');
          if (!link) return;

          var url = link.href;
          var hostname = window.location.hostname;
          var isExternal = link.hostname && link.hostname !== hostname;
          var isDownload = link.hasAttribute('download') || /\\.(pdf|zip|tar|gz|exe|pkg)$/i.test(url);

          if (isExternal) {
            trackEvent('click_external', { url: url, link_text: (link.innerText || '').trim() });
          } else if (isDownload) {
            trackEvent('download', { file_name: url.split('/').pop(), url: url });
          }

          if (link.classList.contains('toc-link')) {
            trackEvent('toc_click', { target_id: link.getAttribute('href'), title: (link.innerText || '').trim() });
          }

          if (link.classList.contains('heading-anchor')) {
            trackEvent('permalink_click', { url: url });
          }
        });

        ${trackSearch ? `
        document.addEventListener('input', function(e) {
          if (e.target && e.target.id === 'docmd-search-input') {
            var query = (e.target.value || '').trim();
            if (query.length < 3) return;
            clearTimeout(searchDebounceTimer);
            searchDebounceTimer = setTimeout(function() {
              trackEvent('search', { search_term: query });
            }, 1000);
          }
        });
        ` : ''}
      })();
    </script>\n`;
  }

  return { headScriptsHtml, bodyScriptsHtml };
}
