/**
 * Validates that a string is an absolute https:// URL and nothing else.
 *
 * `z.string().url()` (used elsewhere for generic "is this a URL" checks)
 * accepts *any* scheme the WHATWG URL parser recognizes — including
 * `javascript:`, `data:`, `file:`, and arbitrary custom schemes — so it is
 * not sufficient on its own for a value that will later be rendered as a
 * clickable link (e.g. the admin-configured InstaPay payment link shown to
 * customers at checkout, spec §19). This helper is the stricter check used
 * anywhere admin input becomes a link a customer might click.
 */
export function isSafeHttpsUrl(value: string): boolean {
  if (!value) return false;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:';
}
