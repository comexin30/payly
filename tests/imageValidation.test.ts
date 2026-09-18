import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesImageSignature, MAX_IMAGE_BYTES } from '../src/lib/imageValidation';

test('accepts a real PNG signature', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(matchesImageSignature(png, 'image/png'), true);
});

test('accepts a real JPEG signature', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(matchesImageSignature(jpeg, 'image/jpeg'), true);
});

test('accepts a real WebP (RIFF....WEBP) signature', () => {
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(matchesImageSignature(webp, 'image/webp'), true);
});

test('rejects an HTML file renamed to look like a PNG (spoofed Content-Type)', () => {
  const fakeHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  assert.equal(matchesImageSignature(fakeHtml, 'image/png'), false);
});

test('rejects an SVG (which can embed <script>) regardless of claimed type', () => {
  const svg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
  assert.equal(matchesImageSignature(svg, 'image/png'), false);
  assert.equal(matchesImageSignature(svg, 'image/svg+xml'), false);
});

test('rejects an empty buffer', () => {
  assert.equal(matchesImageSignature(new Uint8Array([]), 'image/png'), false);
});

test('max size constant matches the documented 5MB limit', () => {
  assert.equal(MAX_IMAGE_BYTES, 5 * 1024 * 1024);
});
