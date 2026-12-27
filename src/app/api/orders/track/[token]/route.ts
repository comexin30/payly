import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Preferred guest order lookup: a single high-entropy (UUID v4, 122 bits of
 * randomness) token emailed to the customer at checkout. Unlike order
 * number + email, this token cannot practically be guessed, so no separate
 * "second factor" is required to resolve it — rate limiting here is
 * defense in depth against automated scraping, not a brute-force control.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const resolvedParams = await params;
  const ip = getClientIp(req);
  // Sensitive lookup endpoint: fail CLOSED if the limiter itself errors,
  // rather than silently allowing unrestricted scraping of guest tokens.
  const rl = await checkRateLimit(`order-track:${ip}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  if (!UUID_RE.test(resolvedParams.token)) {
    return NextResponse.json({ error: 'Invalid tracking link.' }, { status: 400 });
  }

  const supabase = createAdminClient();
  let { data: order, error } = await supabase
    .from('orders')
    .select(
      'order_number, status, quantity, total_egp, payment_method, account_type, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
    )
    .eq('guest_token', resolvedParams.token)
    .maybeSingle();

  if (error && (error as { code?: string }).code === '42703') {
    const retry = await supabase
      .from('orders')
      .select(
        'order_number, status, quantity, total_egp, payment_method, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
      )
      .eq('guest_token', resolvedParams.token)
      .maybeSingle();
    order = retry.data ? { ...retry.data, account_type: null } : null;
    error = retry.error;
  }

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found for this tracking link.' }, { status: 404 });
  }

  return NextResponse.json({ order });
}
