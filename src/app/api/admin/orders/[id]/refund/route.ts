import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';
import { isRefundableStatus } from '@/lib/orderStatus';
import { OrderStatus } from '@/lib/types';
import { notify } from '@/lib/notifications';

const schema = z.object({
  reason: z.string().trim().min(3).max(1000),
  method: z.enum(['instapay', 'telda', 'other']),
  reference: z.string().trim().min(3).max(160),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-refund:${session.userId}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Refund method, reference, and reason are required.', issues: parsed.error.flatten() }, { status: 400 });

  const supabase = createAdminClient();
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, status, order_number, customer_email')
    .eq('id', id)
    .maybeSingle();
  if (orderError || !order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const status = order.status as OrderStatus;
  if (!isRefundableStatus(status)) return NextResponse.json({ error: 'This order is not in a refundable paid state.' }, { status: 409 });

  const { error } = await supabase.rpc('admin_refund_order', {
    p_order_id: id,
    p_expected_status: status,
    p_actor: session.userId,
    p_reason: parsed.data.reason,
    p_method: parsed.data.method,
    p_reference: parsed.data.reference,
  });
  if (error) {
    if (error.message.includes('order_status_stale')) return NextResponse.json({ error: 'This order changed status. Refresh and try again.' }, { status: 409 });
    if (error.message.includes('duplicate key')) return NextResponse.json({ error: 'A refund has already been recorded for this order.' }, { status: 409 });
    console.error('admin_refund_order failed', error.message);
    return NextResponse.json({ error: 'Could not record this refund.' }, { status: 400 });
  }

  await notify({ type: 'order_refunded', to: order.customer_email, orderNumber: order.order_number });
  return NextResponse.json({ ok: true });
}
