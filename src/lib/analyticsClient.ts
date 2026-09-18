'use client';

const SESSION_KEY = 'payly_analytics_session';

function sessionId(): string {
  if (typeof window === 'undefined') return '';
  let value = window.sessionStorage.getItem(SESSION_KEY);
  if (!value) {
    value = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_KEY, value);
  }
  return value;
}

export type AnalyticsEventType = 'page_view' | 'product_view' | 'checkout_started';

export function trackEvent(
  event_type: AnalyticsEventType,
  payload: { product_id?: string; path?: string; metadata?: Record<string, unknown> } = {}
) {
  if (typeof window === 'undefined') return;
  const body = JSON.stringify({ event_type, session_id: sessionId(), path: payload.path ?? window.location.pathname, product_id: payload.product_id, metadata: payload.metadata ?? {} });
  if (navigator.sendBeacon) {
    const ok = navigator.sendBeacon('/api/analytics', new Blob([body], { type: 'application/json' }));
    if (ok) return;
  }
  fetch('/api/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
}
