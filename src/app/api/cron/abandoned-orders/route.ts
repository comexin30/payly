import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSettings } from '@/lib/settings';
import { notify } from '@/lib/notifications';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  // Authenticate before touching the shared rate-limit bucket so anonymous
  // traffic cannot throttle the legitimate scheduled job.
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`cron-abandoned:${getClientIp(req)}`, 12, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const settings = await getSettings();
  if (!settings.abandoned_order_reminders_enabled) return NextResponse.json({ ok: true, skipped: 'disabled' });

  const supabase = createAdminClient();
  const now = Date.now();
  const oldest = new Date(now - Math.max(settings.abandoned_order_cancel_hours + 24, 72) * 3600_000).toISOString();
  const cutoff15 = new Date(now - 15 * 60_000).toISOString();
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, order_number, customer_email, guest_token, created_at, coupon_code')
    .eq('status', 'pending_payment')
    .gte('created_at', oldest)
    .lte('created_at', cutoff15)
    .order('created_at', { ascending: true })
    .limit(250);
  if (error) return NextResponse.json({ error: 'Could not load unpaid orders.' }, { status: 500 });

  let reminded = 0, cancelled = 0;
  for (const order of orders ?? []) {
    const ageMinutes = (now - new Date(order.created_at).getTime()) / 60_000;
    const cancelMinutes = settings.abandoned_order_cancel_hours * 60;
    let stage: '15m' | '2h' | 'final' | null = null;
    if (ageMinutes >= cancelMinutes) {
      const { data: done } = await supabase.from('abandoned_order_reminders').select('id').eq('order_id', order.id).eq('reminder_type', 'auto_cancel').maybeSingle();
      if (!done) {
        const { error: cancelError } = await supabase.rpc('system_cancel_abandoned_order', { p_order_id: order.id });
        if (!cancelError) {
          await supabase.from('abandoned_order_reminders').insert({ order_id: order.id, reminder_type: 'auto_cancel' });
          await notify({ type: 'order_cancelled', to: order.customer_email, orderNumber: order.order_number });
          cancelled++;
        }
      }
      continue;
    }
    if (ageMinutes >= Math.max(120, cancelMinutes - 240)) stage = 'final';
    else if (ageMinutes >= 120) stage = '2h';
    else if (ageMinutes >= 15) stage = '15m';
    if (!stage) continue;

    const { data: existing } = await supabase.from('abandoned_order_reminders').select('id').eq('order_id', order.id).eq('reminder_type', stage).maybeSingle();
    if (existing) continue;
    const delivered = await notify({ type: 'abandoned_payment_reminder', to: order.customer_email, orderNumber: order.order_number, trackingToken: order.guest_token, stage });
    if (delivered) {
      const { error: logError } = await supabase.from('abandoned_order_reminders').insert({ order_id: order.id, reminder_type: stage });
      if (!logError) reminded++;
    }
  }
  return NextResponse.json({ ok: true, reminded, cancelled, checked: orders?.length ?? 0 });
}
