/**
 * Returns the canonical public site URL.
 *
 * Production deliberately has no localhost fallback: a missing or invalid
 * NEXT_PUBLIC_SITE_URL should fail deployment/build rather than silently
 * emitting broken canonical, sitemap, auth or email links.
 */
export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('NEXT_PUBLIC_SITE_URL is required in production. Set it to the public https:// Payly URL.');
    }
    return 'http://localhost:3000';
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('NEXT_PUBLIC_SITE_URL must be a valid absolute URL.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('NEXT_PUBLIC_SITE_URL must use http:// or https://.');
  }
  if (process.env.NODE_ENV === 'production') {
    if (url.protocol !== 'https:') throw new Error('NEXT_PUBLIC_SITE_URL must use https:// in production.');
    if (['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
      throw new Error('NEXT_PUBLIC_SITE_URL cannot point to localhost in production.');
    }
  }

  return url.toString().replace(/\/$/, '');
}
