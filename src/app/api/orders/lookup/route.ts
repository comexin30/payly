import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  order_number: z.string().trim().min(8).max(40),
  email: z.string().trim().email().max(320),
});

/**
 * Legacy-friendly order lookup without putting the customer's email in the
 * browser URL. Successful lookup returns the order's high-entropy tracking
 * token and the UI immediately navigates to /orders/track/<token>.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`order-lookup:${ip}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid order number and email.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('orders')
    .select('guest_token')
    .eq('order_number', parsed.data.order_number)
    .ilike('customer_email', parsed.data.email)
    .maybeSingle();

  if (error || !data?.guest_token) {
    return NextResponse.json({ error: 'Order not found for that order number and email.' }, { status: 404 });
  }

  return NextResponse.json({ tracking_token: data.guest_token });
}
