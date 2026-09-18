import { SupabaseClient } from '@supabase/supabase-js';

/**
 * Reserves the next order number atomically via the `generate_order_number`
 * Postgres function (supabase/schema.sql), which uses an UPSERT counter row
 * per day. Postgres serializes concurrent callers on that row, so this
 * cannot produce a duplicate the way `COUNT(today's orders) + 1` could.
 */
export async function reserveOrderNumber(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase.rpc('generate_order_number');
  if (error || !data) {
    throw new Error(error?.message ?? 'Could not generate an order number.');
  }
  return data as string;
}
