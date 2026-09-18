import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { notify } from '@/lib/notifications';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';

const FULFILLMENT_METHODS = [
  'account_invite',
  'activation_code',
  'gift_link',
  'subscription_activation',
  'manual_setup',
  'other',
] as const;

const schema = z.object({
  method: z.enum(FULFILLMENT_METHODS).nullable(),
  delivery_details: z.string().max(4000).nullable().optional(),
  customer_instructions: z.string().max(4000).nullable().optional(),
  admin_notes: z.string().max(4000).nullable().optional(),
  mark_fulfilled: z.boolean().optional().default(false),
});

/**
 * Admin-only fulfillment workspace for a single order (spec §19). Saving
 * details and marking an order fulfilled both go through the atomic
 * `admin_upsert_fulfillment` Postgres function, so the fulfillment row and
 * the order's status transition (processing -> fulfilled) can never end up
 * inconsistent, and the transition is always recorded in
 * order_status_history like every other status change.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-fulfillment:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid fulfillment details.', issues: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .rpc('admin_upsert_fulfillment', {
      p_order_id: resolvedParams.id,
      p_actor: session.userId,
      p_method: input.method,
      p_delivery_details: input.delivery_details ?? null,
      p_customer_instructions: input.customer_instructions ?? null,
      p_admin_notes: input.admin_notes ?? null,
      p_mark_fulfilled: input.mark_fulfilled,
    })
    .single();

  if (error || !data) {
    const message = error?.message ?? '';
    if (message.includes('order_not_processing')) {
      return NextResponse.json(
        { error: 'Only an order that is currently "Processing" can be marked fulfilled.' },
        { status: 409 }
      );
    }
    if (message.includes('order_not_found')) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }
    console.error('admin_upsert_fulfillment failed', message);
    return NextResponse.json({ error: 'Could not save fulfillment details.' }, { status: 400 });
  }

  if (input.mark_fulfilled) {
    const { data: order } = await supabase
      .from('orders')
      .select('order_number, customer_email, guest_token')
      .eq('id', resolvedParams.id)
      .maybeSingle();
    if (order) {
      await supabase.from('analytics_events').insert({ event_type: 'order_fulfilled', order_id: resolvedParams.id, path: '/api/admin/orders/fulfillment' });
      await notify({ type: 'order_fulfilled', to: order.customer_email, orderNumber: order.order_number, trackingToken: order.guest_token });
    }
  }

  return NextResponse.json({ fulfillment: data });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-fulfillment-read:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('fulfillments')
    .select('*')
    .eq('order_id', resolvedParams.id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Could not load fulfillment details.' }, { status: 500 });
  return NextResponse.json({ fulfillment: data ?? null });
}
