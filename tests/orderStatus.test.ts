import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, ALLOWED_TRANSITIONS, ORDER_STATUSES, isRefundableStatus } from '../src/lib/orderStatus';

test('cannot jump from pending_payment straight to completed/processing/fulfilled', () => {
  assert.equal(canTransition('pending_payment', 'completed'), false);
  assert.equal(canTransition('pending_payment', 'processing'), false);
  assert.equal(canTransition('pending_payment', 'fulfilled'), false);
});

test('payment_confirmed is only produced by payment verification, never generic status mutation', () => {
  for (const from of ORDER_STATUSES) {
    if (from === 'payment_confirmed') continue;
    assert.equal(ALLOWED_TRANSITIONS[from].includes('payment_confirmed'), false);
  }
});

test('generic happy-path transition only advances paid order to processing and fulfilled to completed', () => {
  assert.equal(canTransition('payment_confirmed', 'processing'), true);
  assert.equal(canTransition('processing', 'fulfilled'), false, 'fulfillment must use the dedicated fulfillment RPC');
  assert.equal(canTransition('fulfilled', 'completed'), true);
});

test('only unpaid/pre-verification orders can be generically cancelled', () => {
  assert.equal(canTransition('pending_payment', 'cancelled'), true);
  assert.equal(canTransition('payment_verification', 'cancelled'), false);
  assert.equal(canTransition('payment_confirmed', 'cancelled'), false);
  assert.equal(canTransition('processing', 'cancelled'), false);
  assert.equal(canTransition('fulfilled', 'cancelled'), false);
});

test('refund is never a generic status transition', () => {
  for (const from of ORDER_STATUSES) {
    if (from === 'refunded') continue;
    assert.equal(ALLOWED_TRANSITIONS[from].includes('refunded'), false);
  }
});

test('dedicated refund workflow only accepts states where money has been verified', () => {
  assert.equal(isRefundableStatus('pending_payment'), false);
  assert.equal(isRefundableStatus('payment_verification'), false);
  assert.equal(isRefundableStatus('payment_confirmed'), true);
  assert.equal(isRefundableStatus('processing'), true);
  assert.equal(isRefundableStatus('fulfilled'), true);
  assert.equal(isRefundableStatus('completed'), true);
  assert.equal(isRefundableStatus('cancelled'), false);
  assert.equal(isRefundableStatus('refunded'), false);
});

test('cancelled and refunded are terminal states', () => {
  assert.deepEqual(ALLOWED_TRANSITIONS.cancelled, []);
  assert.deepEqual(ALLOWED_TRANSITIONS.refunded, []);
});

test('a same-status transition remains a no-op', () => {
  assert.equal(canTransition('processing', 'processing'), true);
});
