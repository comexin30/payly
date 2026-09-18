import { createClient } from './supabase/server';
import { createAdminClient } from './supabase/admin';

export interface AdminSession {
  userId: string;
  email: string;
  role: string;
}

/**
 * Returns the current admin's session if the visitor is (a) logged in via
 * Supabase Auth and (b) present in the admin_users table. Returns null
 * otherwise — callers should redirect to /admin/login.
 *
 * This is the single gate all admin pages and API routes go through, so
 * "is this person an admin" is answered in exactly one place.
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) return null;

  // Use the server-only service-role client for this membership lookup.
  // The admin_users table intentionally has RLS that prevents non-admin
  // browser sessions from reading it; using the normal client here would
  // therefore make a real admin look unauthorized.
  const adminClient = createAdminClient();
  const { data: adminRow, error: adminError } = await adminClient
    .from('admin_users')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError) {
    throw new Error(`Could not verify admin membership: ${adminError.message}`);
  }
  if (!adminRow) return null;

  return { userId: user.id, email: user.email, role: adminRow.role };
}
