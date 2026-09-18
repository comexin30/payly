/**
 * Defense-in-depth validation for path/body params that are supposed to be
 * a Postgres uuid before they're ever passed to Supabase. Without this, an
 * arbitrary string reaches `.eq('id', value)` and either errors in a way
 * that could leak DB internals (see src/lib/apiError.ts) or, in the worst
 * case, behaves unexpectedly depending on the query builder. Cheap to
 * apply everywhere an admin/order/product/payment/ticket/fulfillment ID
 * comes from the request rather than from a prior trusted DB read.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function assertUuidOr400(value: unknown): string | null {
  return isUuid(value) ? value : null;
}
