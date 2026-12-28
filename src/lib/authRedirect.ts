const PRODUCTION_SITE_URL = 'https://payly-snowy.vercel.app';

/**
 * Returns the canonical site URL for Supabase auth redirects (password reset,
 * signup confirmation, etc.). Deliberately ignores Vercel preview origins so
 * emailed links never bounce users onto Vercel Deployment Protection login.
 */
export function getAuthSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      const isLocal = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
      if (parsed.protocol === 'https:' && !(process.env.NODE_ENV === 'production' && isLocal)) {
        return parsed.toString().replace(/\/+$/, '');
      }
      if (process.env.NODE_ENV !== 'production' && parsed.protocol === 'http:' && isLocal) {
        return parsed.toString().replace(/\/+$/, '');
      }
    } catch {
      // Fall through to safe localhost / canonical production origin below.
    }
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return window.location.origin.replace(/\/+$/, '');
    }
  }

  return PRODUCTION_SITE_URL;
}

export function getPasswordResetRedirectUrl(): string {
  return `${getAuthSiteUrl()}/auth/callback?next=/account/reset-password`;
}

export function getSignupRedirectUrl(nextPath: string): string {
  return `${getAuthSiteUrl()}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}
