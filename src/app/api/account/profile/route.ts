import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

const updateSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  whatsapp: z.string().trim().refine((value) => value === '' || /^\d{6,15}$/.test(value), { message: 'WhatsApp must contain 6–15 digits only.' }),
});

async function currentUser() {
  const auth = await createClient();
  const { data: { user } } = await auth.auth.getUser();
  return user;
}

export async function GET() {
  const user = await currentUser();
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`account-profile-read:${user.id}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const supabase = createAdminClient();
  let { data: customer } = await supabase
    .from('customers')
    .select('id, full_name, email, whatsapp, referral_code')
    .eq('user_id', user.id)
    .maybeSingle();

  // Older/manual Auth users (including an admin account created before the
  // customer-profile trigger existed) may legitimately have no customers
  // row. Repair that state on first profile load instead of leaving the
  // settings page stuck on "Loading profile…" forever.
  if (!customer) {
    const metadata = user.user_metadata ?? {};
    const fullName = String(metadata.full_name ?? user.email.split('@')[0] ?? 'Customer')
      .trim()
      .slice(0, 120) || 'Customer';
    const whatsapp = String(metadata.whatsapp ?? '').trim().slice(0, 30);
    const { data: created, error: createError } = await supabase
      .from('customers')
      .upsert(
        { user_id: user.id, full_name: fullName, email: user.email, whatsapp },
        { onConflict: 'user_id' }
      )
      .select('id, full_name, email, whatsapp, referral_code')
      .single();

    if (createError || !created) {
      return NextResponse.json({ error: 'Could not create your account profile.' }, { status: 500 });
    }
    customer = created;
  }

  const [{ count: qualified }, { count: pending }] = await Promise.all([
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_customer_id', customer.id).eq('status', 'qualified'),
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_customer_id', customer.id).eq('status', 'pending'),
  ]);
  return NextResponse.json({ profile: customer, referrals: { qualified: qualified ?? 0, pending: pending ?? 0 } });
}

export async function PATCH(req: NextRequest) {
  const user = await currentUser();
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`account-profile:${user.id}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Please check your profile details.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase.from('customers').update(parsed.data).eq('user_id', user.id).select('full_name, email, whatsapp, referral_code').single();
  if (error) return NextResponse.json({ error: 'Could not update your profile.' }, { status: 500 });
  await supabase.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, full_name: parsed.data.full_name, whatsapp: parsed.data.whatsapp } });
  return NextResponse.json({ profile: data });
}
