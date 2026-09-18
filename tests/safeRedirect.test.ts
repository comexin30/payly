import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeRedirectPath } from '../src/lib/safeRedirect';

const FALLBACK = '/account/dashboard';

test('allows a plain internal relative path', () => {
  assert.equal(safeRedirectPath('/dashboard', FALLBACK), '/dashboard');
});

test('allows a nested internal relative path', () => {
  assert.equal(safeRedirectPath('/admin/dashboard/orders', FALLBACK), '/admin/dashboard/orders');
});

test('allows /orders', () => {
  assert.equal(safeRedirectPath('/orders', FALLBACK), '/orders');
});

test('rejects an absolute https URL', () => {
  assert.equal(safeRedirectPath('https://evil.com', FALLBACK), FALLBACK);
});

test('rejects an absolute http URL', () => {
  assert.equal(safeRedirectPath('http://evil.com', FALLBACK), FALLBACK);
});

test('rejects a protocol-relative URL', () => {
  assert.equal(safeRedirectPath('//evil.com', FALLBACK), FALLBACK);
});

test('rejects a backslash trick', () => {
  assert.equal(safeRedirectPath('/\\evil.com', FALLBACK), FALLBACK);
  assert.equal(safeRedirectPath('\\\\evil.com', FALLBACK), FALLBACK);
});

test('rejects a URL-encoded protocol-relative payload', () => {
  assert.equal(safeRedirectPath('/%2F%2Fevil.com', FALLBACK), FALLBACK);
  assert.equal(safeRedirectPath('/%5Cevil.com', FALLBACK), FALLBACK);
});

test('rejects a malformed percent-encoding without throwing', () => {
  assert.equal(safeRedirectPath('/%', FALLBACK), FALLBACK);
});

test('rejects a javascript: URL', () => {
  assert.equal(safeRedirectPath('javascript:alert(1)', FALLBACK), FALLBACK);
});

test('rejects a data: URL', () => {
  assert.equal(safeRedirectPath('data:text/html,<script>alert(1)</script>', FALLBACK), FALLBACK);
});

test('rejects a bare host with no leading slash', () => {
  assert.equal(safeRedirectPath('evil.com', FALLBACK), FALLBACK);
});

test('falls back on missing/empty input', () => {
  assert.equal(safeRedirectPath(null, FALLBACK), FALLBACK);
  assert.equal(safeRedirectPath(undefined, FALLBACK), FALLBACK);
  assert.equal(safeRedirectPath('', FALLBACK), FALLBACK);
});
