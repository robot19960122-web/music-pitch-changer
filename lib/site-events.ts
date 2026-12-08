export type EventName = 'page_view' | 'task_start' | 'task_complete' | 'export' | 'import_complete' | 'compare_complete' | 'task_error' | 'checkout';
export type EventProps = Record<string, string | number | boolean>;

type EventWindow = Window & {
  __shipsiteEvents?: { name: string; path: string; at: string }[];
  gtag?: (...args: unknown[]) => void;
  plausible?: (...args: unknown[]) => void;
  clarity?: (...args: unknown[]) => void;
};

export function track(name: EventName, props: EventProps = {}) {
  const browser = window as EventWindow;
  const path = browser.location.pathname;
  (browser.__shipsiteEvents ??= []).push({ name, path, at: new Date().toISOString() });
  const body = new Blob([JSON.stringify({ name, path, props })], { type: 'application/json' });
  const endpoint = '/api/_site/events';
  try {
    if (!navigator.sendBeacon?.(endpoint, body)) {
      void fetch(endpoint, { method: 'POST', body, keepalive: true })
        .then(response => response.body?.cancel()).catch(() => {});
    }
  } catch { /* Telemetry must not interrupt the tool. */ }
  if (process.env.NEXT_PUBLIC_BUILD_ENV === 'production') {
    try { browser.gtag?.('event', name, props); } catch { /* optional vendor */ }
    try { browser.plausible?.(name, { props }); } catch { /* optional vendor */ }
    try {
      browser.clarity?.('event', name);
      browser.clarity?.('set', 'funnel_step', name);
    } catch { /* optional vendor */ }
  }
}

const attempts = new Set<string>();
export function startAttempt(tool: string): EventProps {
  const attempt = { tool, attempt_id: crypto.randomUUID() };
  track('task_start', { ...attempt, retry: attempts.has(tool) });
  attempts.add(tool);
  return attempt;
}
