import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeJsonLd } from '../src/lib/jsonLd';

test('JSON-LD serialization cannot terminate a script element', () => {
  const result = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.equal(result.includes('</script>'), false);
  assert.equal(result.includes('\\u003c/script>'), true);
});

test('JSON-LD serialization escapes U+2028 and U+2029', () => {
  const result = serializeJsonLd({ text: `a\u2028b\u2029c` });
  assert.equal(result.includes('\\u2028'), true);
  assert.equal(result.includes('\\u2029'), true);
});
