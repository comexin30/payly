import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { notify } from '@/lib/notifications';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';

const schema = z.object({
  rejection_reason: z.string().min(3).max(500),
});

/**
 * Explicit "Reject Payment" action. Rejecting records the reason and the
 * admin, atomically returns the order to pending_payment (via the
 * `admin_reject_payment` Postgres function, single transaction) so the
 * customer can submit a corrected payment, and notifies the customer.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-reject:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'A rejection reason is required.' }, { status: 400 });
  }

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
    .rpc('admin_reject_payment', {
      p_payment_id: resolvedParams.id,
      p_actor: session.userId,
      p_reason: parsed.data.rejection_reason,
    })
    .single();

  if (rpcError || !order) {
    if (rpcError?.message.includes('payment_not_pending')) {
      return NextResponse.json({ error: 'This payment is no longer pending.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Could not reject this payment.' }, { status: 400 });
  }

  const orderRow = order as { order_number: string; customer_email: string; guest_token?: string };
  await notify({
    type: 'payment_rejected',
    to: orderRow.customer_email,
    orderNumber: orderRow.order_number,
    reason: parsed.data.rejection_reason,
    trackingToken: orderRow.guest_token,
  });

  return NextResponse.json({ ok: true });
}
