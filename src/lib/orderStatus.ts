import { OrderStatus } from './types';

export const ORDER_STATUSES: OrderStatus[] = [
  'pending_payment',
  'payment_verification',
  'payment_confirmed',
  'processing',
  'fulfilled',
  'completed',
  'cancelled',
  'refunded',
];

/**
 * Generic status changes are deliberately conservative. Payment verification
 * and refunds have dedicated atomic actions because both carry additional
 * audit/accounting side effects. In particular, a paid order can never be
 * changed to Cancelled by the generic status endpoint.
 */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['cancelled'],
  payment_verification: [],
  payment_confirmed: ['processing'],
  processing: [],
  fulfilled: ['completed'],
  completed: [],
  cancelled: [],
  refunded: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isRefundableStatus(status: OrderStatus): boolean {
  return ['payment_confirmed', 'processing', 'fulfilled', 'completed'].includes(status);
}
