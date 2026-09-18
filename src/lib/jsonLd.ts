/**
 * Safe serialization for JSON-LD embedded in a <script> element.
 * Escaping '<' prevents an admin-controlled string such as </script> from
 * terminating the script context. U+2028/U+2029 are escaped for broad JS
 * parser compatibility.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
