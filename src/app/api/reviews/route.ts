import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  order_number: z.string().min(1).max(40),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional(),
  comment: z.string().trim().min(10).max(1500),
});

export async function POST(req: NextRequest) {
  const auth = await createClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user?.email) return NextResponse.json({ error: 'Sign in to leave a review.' }, { status: 401 });
  const rl = await checkRateLimit(`review:${user.id}`, 8, 3600, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Please check your review.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: customer } = await supabase.from('customers').select('id, full_name').eq('user_id', user.id).maybeSingle();
  if (!customer) return NextResponse.json({ error: 'Customer profile not found.' }, { status: 404 });
  const { data: order } = await supabase
    .from('orders')
    .select('id, product_id, status, customer_id, customer_email')
    .eq('order_number', parsed.data.order_number)
    .maybeSingle();
  if (!order || (order.customer_id !== customer.id && order.customer_email.toLowerCase() !== user.email.toLowerCase())) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }
  if (!['fulfilled', 'completed'].includes(order.status)) {
    return NextResponse.json({ error: 'You can review a subscription after it has been fulfilled.' }, { status: 409 });
  }

  const { error } = await supabase.from('reviews').insert({
    product_id: order.product_id,
    order_id: order.id,
    customer_id: customer.id,
    customer_name: customer.full_name,
    rating: parsed.data.rating,
    title: parsed.data.title || null,
    comment: parsed.data.comment,
    status: 'pending',
  });
  if (error) {
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'You already reviewed this order.' }, { status: 409 });
    console.error('review insert failed', error.message);
    return NextResponse.json({ error: 'Could not submit your review.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
