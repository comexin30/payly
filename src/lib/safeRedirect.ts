/**
 * Validates a client-supplied "next" redirect target and returns a safe
 * internal path, or `fallback` if the candidate is missing/unsafe.
 *
 * Only allows single-leading-slash relative paths (e.g. "/admin/dashboard",
 * "/account/dashboard/orders/PAY-123"). Rejects:
 *  - absolute URLs ("https://evil.com", "http://...")
 *  - protocol-relative URLs ("//evil.com" — the browser treats this as
 *    same-scheme, different-host)
 *  - backslash tricks some browsers still normalize to forward slashes
 *    ("/\evil.com", "\\evil.com")
 *  - anything that doesn't start with exactly one "/"
 *  - control characters / whitespace that could smuggle a scheme past a
 *    naive check (e.g. "/\t/evil.com", encoded variants)
 *
 * Never trust "next"/"redirect"/"callback" query params for navigation
 * without running them through a helper like this one first (spec §23).
 */
export function safeRedirectPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate) return fallback;

  // Reject anything containing a backslash anywhere — browsers and some
  // URL parsers normalize "\" to "/", which can turn "/\evil.com" into
  // "//evil.com" after the fact.
  if (candidate.includes('\\')) return fallback;

  // Decode once to catch encoded slashes/backslashes (e.g. "%2F%2Fevil.com",
  // "/%5Cevil.com") without executing the result — if decoding changes
  // the string in a way that would introduce a protocol-relative prefix,
  // treat it as unsafe.
  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return fallback;
  }
  if (decoded.includes('\\')) return fallback;

  // Must be a single-leading-slash relative path: starts with "/" but not
  // "//" or "/\" (both of which browsers can interpret as protocol-relative
  // external URLs), and must not itself parse as an absolute URL.
  if (!decoded.startsWith('/') || decoded.startsWith('//')) return fallback;

  // Belt and suspenders: try to resolve it against a fixed dummy origin and
  // confirm the resulting URL's origin didn't change and there's no
  // embedded scheme (e.g. "/javascript:alert(1)" style tricks, or
  // "/https:/evil.com" being reinterpreted).
  try {
    const resolved = new URL(decoded, 'https://internal.invalid');
    if (resolved.origin !== 'https://internal.invalid') return fallback;
  } catch {
    return fallback;
  }

  return decoded;
}
