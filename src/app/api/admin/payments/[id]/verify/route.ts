import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { notify } from '@/lib/notifications';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';

/**
 * Explicit "Verify Payment" action — distinct from moving an order's status
 * dropdown. Verifying marks the payment verified with who and when, and
 * atomically advances the order to payment_confirmed via the
 * `admin_verify_payment` Postgres function (single transaction, so the
 * payment and order can never end up inconsistent), then notifies the
 * customer. This is the only code path that should ever set
 * verification_status = 'verified'.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-verify:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();

  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('id, verification_status')
    .eq('id', resolvedParams.id)
    .maybeSingle();

  if (paymentError || !payment) {
    return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
  }
  if (payment.verification_status !== 'pending') {
    return NextResponse.json(
      { error: `This payment is already ${payment.verification_status}.` },
      { status: 409 }
    );
  }

  const { data: order, error: rpcError } = await supabase
    .rpc('admin_verify_payment', { p_payment_id: resolvedParams.id, p_actor: session.userId })
    .single();

  if (rpcError || !order) {
    if (rpcError?.message.includes('payment_not_pending')) {
      return NextResponse.json({ error: 'This payment is no longer pending.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Could not verify this payment.' }, { status: 400 });
  }

  const orderRow = order as { id: string; order_number: string; customer_email: string; product_id?: string };
  await supabase.from('referrals').update({ status: 'qualified', qualified_at: new Date().toISOString() }).eq('referred_order_id', orderRow.id).eq('status', 'pending');
  await supabase.from('analytics_events').insert({ event_type: 'payment_verified', order_id: orderRow.id, product_id: orderRow.product_id ?? null, path: '/api/admin/payments/verify' });
  await notify({ type: 'payment_confirmed', to: orderRow.customer_email, orderNumber: orderRow.order_number });

  return NextResponse.json({ ok: true });
}
