// Opt-in, privacy-first telemetry and error reporting hooks.
// No external network calls occur unless VITE_POSTHOG_KEY or VITE_SENTRY_DSN are configured
// AND the user has granted analytics consent.

const CONSENT_KEY = 'ir_analytics_consent_v1';

export function readAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(CONSENT_KEY) === 'granted';
}

export function writeAnalyticsConsent(granted: boolean) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
}

export function getTelemetryConfig() {
  const posthogKey = (import.meta.env.VITE_POSTHOG_KEY as string | undefined)?.trim() || '';
  const posthogHost =
    (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.trim() || 'https://app.posthog.com';
  const sentryDsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim() || '';
  return {
    posthogConfigured: Boolean(posthogKey),
    sentryConfigured: Boolean(sentryDsn),
    posthogKey,
    posthogHost,
    sentryDsn,
  };
}

export function trackEvent(eventName: string, properties?: Record<string, string | number | boolean>) {
  if (!readAnalyticsConsent()) return;
  const cfg = getTelemetryConfig();
  if (!cfg.posthogConfigured) return;
  try {
    const endpoint = `${cfg.posthogHost.replace(/\/+$/, '')}/capture/`;
    const body = JSON.stringify({
      api_key: cfg.posthogKey,
      event: eventName,
      properties: {
        ...properties,
        distinct_id: 'ir_anon',
        $current_url: typeof window !== 'undefined' ? window.location.pathname : '/',
      },
    });
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }));
    } else {
      void fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true });
    }
  } catch {
    // Never interrupt product UX on analytics failures
  }
}
