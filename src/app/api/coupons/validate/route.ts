import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { quoteCoupon } from '@/lib/coupons';
import { computeOrderTotal } from '@/lib/pricing';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  product_slug: z.string().min(1).max(120),
  product_variant_id: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(9999),
  code: z.string().min(1).max(60),
  email: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`coupon-quote:${getClientIp(req)}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid coupon request.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: product } = await supabase.from('products').select('id, price_egp, active, max_quantity').eq('slug', parsed.data.product_slug).maybeSingle();
  if (!product?.active || parsed.data.quantity > product.max_quantity) return NextResponse.json({ error: 'This subscription is not available for that quantity.' }, { status: 400 });

  let unitPrice = Number(product.price_egp);
  if (parsed.data.product_variant_id) {
    const { data: variant } = await supabase
      .from('product_variants')
      .select('id, product_id, price_egp, active')
      .eq('id', parsed.data.product_variant_id)
      .maybeSingle();
    if (!variant?.active || variant.product_id !== product.id) return NextResponse.json({ error: 'This subscription option is not available.' }, { status: 400 });
    unitPrice = Number(variant.price_egp);
  } else {
    const { data: firstVariant } = await supabase
      .from('product_variants')
      .select('price_egp')
      .eq('product_id', product.id)
      .eq('active', true)
      .order('display_position', { ascending: true })
      .order('price_egp', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (firstVariant) unitPrice = Number(firstVariant.price_egp);
  }

  let authenticatedEmail: string | undefined;
  try {
    const sessionClient = await createServerClient();
    const { data: { user } } = await sessionClient.auth.getUser();
    if (user?.email) authenticatedEmail = user.email.trim();
  } catch {
    // Guest validation remains supported using the submitted email field.
  }

  // Match POST /api/orders: when signed in, orders are always attributed to the
  // verified session email, so validate coupon ownership against the same email.
  const effectiveEmail = authenticatedEmail || parsed.data.email?.trim() || undefined;

  const subtotal = computeOrderTotal(unitPrice, parsed.data.quantity);
  const quote = await quoteCoupon({ code: parsed.data.code, subtotalEgp: subtotal, customerEmail: effectiveEmail });
  if (!quote.valid) return NextResponse.json({ error: quote.message }, { status: 400 });
  return NextResponse.json({
    code: quote.code,
    discount_type: quote.discountType,
    discount_value: quote.discountValue,
    subtotal_egp: subtotal,
    discount_egp: quote.discountEgp,
    total_egp: quote.totalEgp,
  });
}
