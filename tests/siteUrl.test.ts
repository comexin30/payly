import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSiteUrl } from '../src/lib/siteUrl';

function withEnv(values: Record<string, string | undefined>, fn: () => void) {
  const old = { ...process.env };
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fn();
  } finally {
    process.env = old;
  }
}

test('development may fall back to localhost', () => {
  withEnv({ NODE_ENV: 'development', NEXT_PUBLIC_SITE_URL: undefined }, () => {
    assert.equal(getSiteUrl(), 'http://localhost:3000');
  });
});

test('production requires a configured URL', () => {
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: undefined }, () => {
    assert.throws(() => getSiteUrl(), /required in production/);
  });
});

test('production rejects localhost and non-https URLs', () => {
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' }, () => {
    assert.throws(() => getSiteUrl());
  });
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'http://payly.example' }, () => {
    assert.throws(() => getSiteUrl(), /https/);
  });
});

test('production accepts a public https URL and removes trailing slash', () => {
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://payly.example/' }, () => {
    assert.equal(getSiteUrl(), 'https://payly.example');
  });
});
