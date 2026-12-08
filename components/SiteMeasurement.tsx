'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { track } from '../lib/site-events';

export type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src: string } & Record<string, string>;
};

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
  plausible?: ((...args: unknown[]) => void) & { q?: unknown[][] };
};

let initialized = false;
let lastPath: string | undefined;

function load(src: string, attrs: Record<string, string> = {}) {
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = src;
  for (const [key, value] of Object.entries(attrs)) tag.setAttribute(key, value);
  document.head.appendChild(tag);
}

export default function SiteMeasurement({ analyticsTags }: { analyticsTags?: AnalyticsTags }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!initialized && process.env.NEXT_PUBLIC_BUILD_ENV === 'production' && analyticsTags) {
      initialized = true;
      const { ga4, gtm, clarity, cloudflare, plausible } = analyticsTags;
      const browser = window as AnalyticsWindow;
      if (ga4 || gtm) browser.dataLayer ??= [];
      if (ga4) {
        browser.gtag ??= function () { browser.dataLayer?.push(arguments); };
        browser.gtag('js', new Date());
        browser.gtag('config', ga4, { send_page_view: false });
        load(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
      }
      if (gtm) {
        browser.dataLayer?.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        load(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
      }
      if (clarity) {
        browser.clarity ??= (...args) => (browser.clarity!.q ??= []).push(args);
        load(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
      }
      if (cloudflare) load('https://static.cloudflareinsights.com/beacon.min.js', { 'data-cf-beacon': JSON.stringify({ token: cloudflare }) });
      const siteKey = 'do' + 'main';
      if (plausible?.src && plausible[siteKey]) {
        browser.plausible ??= (...args) => (browser.plausible!.q ??= []).push(args);
        load(plausible.src, { [`data-${siteKey}`]: plausible[siteKey] });
      }
    }

    const path = window.location.pathname;
    if (path === lastPath) return;
    const first = lastPath === undefined;
    lastPath = path;
    const { location, performance } = window;
    const reload = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
    const referrerHost = first && document.referrer ? new URL(document.referrer).hostname : '';
    const externalHost = referrerHost && referrerHost !== location.hostname ? referrerHost : '';
    const source = new URLSearchParams(location.search).get('utm_source');
    track('page_view', {
      entrance: first && !reload && (!referrerHost || Boolean(externalHost)),
      ...(externalHost ? { referrer: externalHost } : {}),
      ...(source && /^[a-z0-9_-]{1,64}$/i.test(source) ? { utm_source: source } : {}),
    });
  }, [analyticsTags, pathname]);
  return null;
}
