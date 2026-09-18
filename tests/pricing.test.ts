import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeOrderTotal, amountsMatch } from '../src/lib/pricing';

test('computes a simple total', () => {
  assert.equal(computeOrderTotal(100, 2), 200);
});

test('rounds to the nearest cent', () => {
  assert.equal(computeOrderTotal(33.333, 3), 100);
});

test('rejects a negative price', () => {
  assert.throws(() => computeOrderTotal(-1, 1));
});

test('rejects a non-integer or zero quantity', () => {
  assert.throws(() => computeOrderTotal(100, 0));
  assert.throws(() => computeOrderTotal(100, 1.5));
});

test('amountsMatch allows sub-cent floating point noise but not real mismatches', () => {
  assert.equal(amountsMatch(199.99, 199.99), true);
  assert.equal(amountsMatch(199.99, 199.990001), true);
  assert.equal(amountsMatch(199.99, 189.99), false);
  assert.equal(amountsMatch(199.99, 200), false);
});
