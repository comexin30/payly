import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { notify, NotificationEvent } from '@/lib/notifications';
import { OrderStatus } from '@/lib/types';
import { ALLOWED_TRANSITIONS, ORDER_STATUSES } from '@/lib/orderStatus';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';

const schema = z.object({
  status: z.enum(ORDER_STATUSES as [OrderStatus, ...OrderStatus[]]),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-status:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: order, error: fetchError } = await supabase
    .from('orders')
    .select('id, status, order_number, customer_email')
    .eq('id', id)
    .maybeSingle();
  if (fetchError || !order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const currentStatus = order.status as OrderStatus;
  const nextStatus = parsed.data.status;
  if (currentStatus === nextStatus) return NextResponse.json({ ok: true });

  if (nextStatus === 'refunded') {
    return NextResponse.json({ error: 'Use the dedicated Record refund action so the manual refund reference is saved.' }, { status: 409 });
  }
  if (!ALLOWED_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    return NextResponse.json(
      { error: `Cannot move an order from "${currentStatus}" directly to "${nextStatus}".` },
      { status: 409 }
    );
  }

  const { error: rpcError } = await supabase.rpc('admin_set_order_status', {
    p_order_id: id,
    p_expected_status: currentStatus,
    p_new_status: nextStatus,
    p_actor: session.userId,
    p_note: parsed.data.note ?? null,
  });
  if (rpcError) {
    if (rpcError.message.includes('order_status_stale')) {
      return NextResponse.json({ error: 'This order changed status elsewhere. Refresh and try again.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Could not update the order status.' }, { status: 400 });
  }

  const eventByStatus: Partial<Record<OrderStatus, NotificationEvent['type']>> = {
    processing: 'order_processing',
    fulfilled: 'order_fulfilled',
    completed: 'order_completed',
    cancelled: 'order_cancelled',
  };
  const eventType = eventByStatus[nextStatus];
  if (eventType) await notify({ type: eventType, to: order.customer_email, orderNumber: order.order_number } as NotificationEvent);

  return NextResponse.json({ ok: true });
}
