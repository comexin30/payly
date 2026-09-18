/**
 * The only place an order's charged total is computed from a product's
 * current price. Once computed, it is stored on the order row
 * (orders.total_egp) and never recalculated from the live product price
 * again — see /api/payments and the analytics queries, which both read
 * total_egp from the order itself so a later price change can never alter
 * a historical order's amount.
 */
export function computeOrderTotal(priceEgp: number, quantity: number): number {
  if (!Number.isFinite(priceEgp) || priceEgp < 0) {
    throw new Error('Invalid product price');
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Invalid quantity');
  }
  return Math.round(priceEgp * quantity * 100) / 100;
}

/** Whether a customer-submitted payment amount matches the order's total.
 * Exact equality, rounded to the cent: the database (submit_payment RPC)
 * enforces exact equality authoritatively, so any client-side use of this
 * helper (e.g. instant form feedback) must agree with that or it would
 * show "looks right" for an amount the server will then reject. */
export function amountsMatch(expectedEgp: number, submittedEgp: number): boolean {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  return round2(expectedEgp) === round2(submittedEgp);
}
