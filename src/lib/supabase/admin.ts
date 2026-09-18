import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Privileged Supabase client using the SERVICE ROLE key.
 *
 * SECURITY: this file must only ever be imported from server-only code
 * (route handlers under src/app/api/**, or server actions). It bypasses
 * Row Level Security, so it is used deliberately and narrowly:
 *   - creating an order at the server-verified price
 *   - admin dashboard reads/writes after the admin session is checked
 *
 * Never import this from a 'use client' component, and never send
 * SUPABASE_SERVICE_ROLE_KEY to the browser.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'Supabase admin client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
