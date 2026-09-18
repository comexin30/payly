import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSafeHttpsUrl } from '../src/lib/url';

test('accepts a plain https URL', () => {
  assert.equal(isSafeHttpsUrl('https://instapay.example/pay/username'), true);
});

test('accepts an https URL with a path and query string', () => {
  assert.equal(isSafeHttpsUrl('https://ipn.eg/S/user/instapay/12345?amount=100'), true);
});

test('rejects plain http (not https)', () => {
  assert.equal(isSafeHttpsUrl('http://instapay.example/pay/username'), false);
});

test('rejects javascript: URLs', () => {
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
});

test('rejects data: URLs', () => {
  assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('rejects file: URLs', () => {
  assert.equal(isSafeHttpsUrl('file:///etc/passwd'), false);
});

test('rejects arbitrary custom schemes', () => {
  assert.equal(isSafeHttpsUrl('intent://evil.example'), false);
});

test('rejects an empty string', () => {
  assert.equal(isSafeHttpsUrl(''), false);
});

test('rejects a malformed URL without throwing', () => {
  assert.equal(isSafeHttpsUrl('not a url'), false);
});
