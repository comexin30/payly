/**
 * Creates or promotes an admin account. Run locally only with the Supabase
 * service-role key available in .env.local.
 *
 * Existing user (recommended):
 *   npm run seed:admin -- --email you@example.com
 *
 * New user: put PAYLY_ADMIN_PASSWORD in .env.local temporarily, run the
 * command above, then remove PAYLY_ADMIN_PASSWORD. A legacy --password flag
 * is still supported, but it is discouraged because shells may save command
 * arguments in history/process listings.
 */
import { createClient } from '@supabase/supabase-js';

function cliArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = (cliArg('--email') ?? process.env.ADMIN_EMAIL)?.trim().toLowerCase();
  const cliPassword = cliArg('--password');
  const password = cliPassword ?? process.env.PAYLY_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD;

  if (!url || !serviceKey) {
    throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error('Pass a valid --email, e.g. npm run seed:admin -- --email you@example.com');
  }
  if (cliPassword) {
    console.warn('Warning: --password can be saved in shell history. Prefer PAYLY_ADMIN_PASSWORD in .env.local for a new user.');
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  async function findUserByEmail(targetEmail: string) {
    for (let page = 1; page <= 100; page += 1) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const user = data.users.find((candidate) => candidate.email?.toLowerCase() === targetEmail.toLowerCase());
      if (user) return user;
      if (data.users.length < 1000) return null;
    }
    throw new Error('Too many auth users to search safely. Promote this account from a dedicated admin script/query instead.');
  }

  let existing = await findUserByEmail(email);
  let userId = existing?.id;

  if (existing) {
    console.log(`User ${email} already existed — promoting to admin.`);
  } else {
    if (!password || password.length < 12) {
      throw new Error(
        'This auth user does not exist yet. Set PAYLY_ADMIN_PASSWORD to a password with at least 12 characters in .env.local, run again, then remove it.',
      );
    }
    const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    userId = data.user?.id;
    existing = data.user ?? null;
    console.log(`Created auth user ${email}.`);
  }

  if (!userId) throw new Error('Could not resolve the admin user ID.');

  const { error: adminError } = await supabase
    .from('admin_users')
    .upsert({ user_id: userId, email, role: 'admin' }, { onConflict: 'user_id' });
  if (adminError) throw adminError;

  // Admins may also use the customer account area. Repair profiles for older
  // users created before the customer-profile trigger existed.
  const { data: existingCustomer, error: customerLookupError } = await supabase
    .from('customers')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (customerLookupError) throw customerLookupError;

  if (!existingCustomer) {
    const localPart = email.split('@')[0] || 'Admin';
    const { error: customerError } = await supabase.from('customers').insert({
      user_id: userId,
      full_name: localPart,
      email,
      whatsapp: '',
    });
    if (customerError) throw customerError;
  }

  console.log(`✔ ${email} can now sign in at /admin/login.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
