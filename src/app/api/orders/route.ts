import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { reserveOrderNumber } from '@/lib/orderNumber';
import { notify } from '@/lib/notifications';
import { getSettings } from '@/lib/settings';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { computeOrderTotal } from '@/lib/pricing';
import { quoteCoupon } from '@/lib/coupons';
import { isSafeHttpsUrl } from '@/lib/url';

const bodySchema = z.object({
  product_slug: z.string().min(1),
  product_variant_id: z.string().uuid().optional(),
  // Upper bound here is just a sanity cap against absurd payloads — the
  // real, product-specific limit is enforced below against
  // products.max_quantity (read from the DB), and again by a database
  // trigger (orders_check_business_rules), so neither this schema nor the
  // client can grant a higher quantity than the product actually allows.
  quantity: z.number().int().min(1).max(9999).default(1),
  customer_name: z.string().min(2).max(120),
  customer_email: z.string().email(),
  customer_whatsapp: z.string().trim().refine((value) => value === '' || /^\d{6,15}$/.test(value), { message: 'WhatsApp must contain 6–15 digits only.' }),
  payment_method: z.enum(['instapay', 'telda']),
  account_type: z.enum(['new', 'existing']).optional(),
  coupon_code: z.string().trim().max(60).optional(),
  referral_code: z.string().trim().max(40).optional(),
  terms_accepted: z.literal(true),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  // Order creation is limited per-IP (guards bulk/bot order spam) and is
  // intentionally generous enough not to bother a real shopper.
  const rl = await checkRateLimit(`order-create:${ip}`, 10, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order details.', issues: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;

  // If the visitor is signed in, determine that server-side from their
  // session cookie — never from anything the client body could claim — and
  // link the order to their customer record so it shows up on their
  // dashboard. Guest checkout (no session) remains fully supported.
  let authenticatedUserId: string | null = null;
  let authenticatedEmail: string | null = null;
  try {
    const sessionClient = await createServerClient();
    const {
      data: { user },
    } = await sessionClient.auth.getUser();
    if (user?.email) {
      authenticatedUserId = user.id;
      authenticatedEmail = user.email;
    }
  } catch {
    // No session / auth not configured — proceed as guest checkout.
  }

  const supabase = createAdminClient();

  let customerId: string | null = null;
  if (authenticatedUserId && authenticatedEmail) {
    const { data: existingCustomer, error: existingCustomerError } = await supabase
      .from('customers')
      .select('id')
      .eq('user_id', authenticatedUserId)
      .maybeSingle();

    if (existingCustomerError) {
      console.error('customer profile lookup failed during checkout', existingCustomerError.message);
      return NextResponse.json({ error: 'Could not load your account profile. Please try again.' }, { status: 500 });
    }

    if (existingCustomer) {
      customerId = existingCustomer.id;
    } else {
      const { data: newCustomer, error: newCustomerError } = await supabase
        .from('customers')
        .insert({
          user_id: authenticatedUserId,
          full_name: input.customer_name,
          email: authenticatedEmail,
          whatsapp: input.customer_whatsapp,
        })
        .select('id')
        .single();
      if (newCustomerError || !newCustomer) {
        console.error('customer profile creation failed during checkout', newCustomerError?.message ?? 'no profile returned');
        return NextResponse.json({ error: 'Could not create your account profile. Please try again.' }, { status: 500 });
      }
      customerId = newCustomer.id;
    }
    // The order is always attributed to the signed-in account's own
    // verified email — never to whatever email the client body claims —
    // so a customer cannot attach an order to someone else's account.
    input.customer_email = authenticatedEmail;
  }

  // Product, selected subscription option, price and quantity limit always
  // come from the database — never from browser-supplied price values.
  const { data: product, error: productError } = await supabase
    .from('products')
    .select('*')
    .eq('slug', input.product_slug)
    .maybeSingle();

  if (productError || !product || !product.active) {
    return NextResponse.json({ error: 'This subscription is not currently available.' }, { status: 404 });
  }

  if (input.quantity > product.max_quantity) {
    return NextResponse.json(
      { error: `You can order at most ${product.max_quantity} of this subscription at a time.` },
      { status: 400 }
    );
  }

  const rawFulfillmentType = (product as Record<string, unknown>).account_fulfillment_type;
  const fulfillmentType: 'both' | 'new_only' | 'existing_only' =
    rawFulfillmentType === 'new_only' || rawFulfillmentType === 'existing_only'
      ? rawFulfillmentType
      : 'both';

  let resolvedAccountType: 'new' | 'existing';
  if (fulfillmentType === 'new_only') {
    if (input.account_type === 'existing') {
      return NextResponse.json({ error: 'This subscription is only available as a new account.' }, { status: 400 });
    }
    resolvedAccountType = 'new';
  } else if (fulfillmentType === 'existing_only') {
    if (input.account_type === 'new') {
      return NextResponse.json({ error: 'This subscription can only be activated on an existing account.' }, { status: 400 });
    }
    resolvedAccountType = 'existing';
  } else {
    if (!input.account_type) {
      return NextResponse.json(
        {
          error: 'Please select an account type before placing your order.',
          issues: { fieldErrors: { account_type: ['Choose New account or Activate on existing account.'] } },
        },
        { status: 400 }
      );
    }
    resolvedAccountType = input.account_type;
  }

  let selectedVariant: { id: string; product_id: string; name: string; price_egp: number; active: boolean } | null = null;
  if (input.product_variant_id) {
    const { data: variant } = await supabase
      .from('product_variants')
      .select('id, product_id, name, price_egp, active')
      .eq('id', input.product_variant_id)
      .maybeSingle();
    if (!variant?.active || variant.product_id !== product.id) {
      return NextResponse.json({ error: 'This subscription option is not currently available.' }, { status: 400 });
    }
    selectedVariant = { ...variant, price_egp: Number(variant.price_egp) };
  } else {
    // Direct/old checkout links remain safe and usable: when a product has
    // options but no explicit selection, use its first active option.
    const { data: variant } = await supabase
      .from('product_variants')
      .select('id, product_id, name, price_egp, active')
      .eq('product_id', product.id)
      .eq('active', true)
      .order('display_position', { ascending: true })
      .order('price_egp', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (variant) selectedVariant = { ...variant, price_egp: Number(variant.price_egp) };
  }

  // Checkout must never let a customer select a payment method that's
  // disabled/unconfigured — checked here as defense in depth alongside the
  // frontend (which shouldn't render a disabled method) and the database
  // trigger (which enforces it even if this check is bypassed).
  const settings = await getSettings();
  const methodEnabled = input.payment_method === 'instapay'
    ? settings.instapay_enabled && Boolean(settings.instapay_username.trim())
    : settings.telda_enabled && Boolean(settings.telda_username.trim());
  const paymentRecipient = input.payment_method === 'instapay' ? settings.instapay_username.trim() : settings.telda_username.trim();
  const rawPaymentLink = input.payment_method === 'instapay' ? settings.instapay_link.trim() : '';
  const paymentLink = rawPaymentLink && isSafeHttpsUrl(rawPaymentLink) ? rawPaymentLink : null;
  if (!methodEnabled) {
    return NextResponse.json({ error: 'This payment method is not currently available.' }, { status: 400 });
  }

  const unitPriceEgp = selectedVariant?.price_egp ?? Number(product.price_egp);
  const subtotalEgp = computeOrderTotal(unitPriceEgp, input.quantity);
  const couponQuote = await quoteCoupon({ code: input.coupon_code, subtotalEgp, customerEmail: input.customer_email });
  if (!couponQuote.valid) {
    return NextResponse.json({ error: couponQuote.message ?? 'This coupon cannot be used.' }, { status: 400 });
  }
  const totalEgp = couponQuote.totalEgp;
  if (!Number.isFinite(totalEgp) || totalEgp < 1) {
    return NextResponse.json({ error: 'The final payable total must be at least EGP 1.' }, { status: 400 });
  }

  let referrerCustomerId: string | null = null;
  let normalizedReferralCode: string | null = null;
  if (input.referral_code?.trim()) {
    normalizedReferralCode = input.referral_code.trim().toUpperCase();
    const { data: referrer } = await supabase
      .from('customers')
      .select('id, referral_code')
      .ilike('referral_code', normalizedReferralCode)
      .maybeSingle();
    if (!referrer) {
      return NextResponse.json({ error: 'Referral code not found.' }, { status: 400 });
    }
    if (customerId && referrer.id === customerId) {
      return NextResponse.json({ error: 'You cannot use your own referral code.' }, { status: 400 });
    }
    referrerCustomerId = referrer.id;
    normalizedReferralCode = referrer.referral_code;
  }

  // Order number is reserved atomically by a DB function (fixes the
  // COUNT(*)+1 race condition). The unique constraint on order_number is
  // still the ultimate guarantee — on the astronomically unlikely chance of
  // a collision (e.g. two counter rows momentarily out of sync after a
  // manual DB edit), retry a couple of times with a freshly reserved number.
  let order: { id: string; order_number: string; total_egp: number; guest_token: string } | null = null;
  let lastError: string | undefined;

  for (let attempt = 0; attempt < 3 && !order; attempt++) {
    const orderNumber = await reserveOrderNumber(supabase).catch((err) => {
      lastError = err instanceof Error ? err.message : String(err);
      return null;
    });
    if (!orderNumber) break;

    const insertPayload = {
      order_number: orderNumber,
      product_id: product.id,
      product_variant_id: selectedVariant?.id ?? null,
      product_variant_name: selectedVariant?.name ?? null,
      unit_price_egp: unitPriceEgp,
      account_type: resolvedAccountType,
      customer_id: customerId,
      customer_name: input.customer_name,
      customer_email: input.customer_email,
      customer_whatsapp: input.customer_whatsapp,
      quantity: input.quantity,
      subtotal_egp: subtotalEgp,
      discount_egp: couponQuote.discountEgp,
      coupon_code: couponQuote.code ?? null,
      referral_code: normalizedReferralCode,
      total_egp: totalEgp,
      status: 'pending_payment',
      payment_method: input.payment_method,
      payment_recipient: paymentRecipient,
      payment_link: paymentLink,
      terms_accepted_at: new Date().toISOString(),
      terms_version: settings.legal_version,
    };

    let { data, error: orderError } = await supabase
      .from('orders')
      .insert(insertPayload)
      .select('id, order_number, total_egp, guest_token')
      .single();

    // Allow checkout to continue smoothly if migration 0022 hasn't been run in Supabase yet.
    if (orderError && (orderError as { code?: string }).code === '42703') {
      console.warn('orders.account_type column missing — run RUN_THIS_IN_SUPABASE_0022.sql');
      const fallbackPayload = { ...insertPayload };
      delete (fallbackPayload as { account_type?: string }).account_type;
      const retry = await supabase
        .from('orders')
        .insert(fallbackPayload)
        .select('id, order_number, total_egp, guest_token')
        .single();
      data = retry.data;
      orderError = retry.error;
    }

    if (data) {
      order = data;
      break;
    }
    lastError = orderError?.message;
    // 23505 = unique_violation; anything else, stop retrying immediately.
    if ((orderError as { code?: string } | null)?.code !== '23505') break;
  }

  if (!order) {
    console.error('order insert failed', lastError);
    return NextResponse.json({ error: 'Could not create the order. Please try again.' }, { status: 500 });
  }

  if (couponQuote.code && couponQuote.couponId) {
    const { error: redemptionError } = await supabase.rpc('reserve_coupon_redemption', {
      p_coupon_id: couponQuote.couponId,
      p_order_id: order.id,
      p_customer_email: input.customer_email,
      p_discount_egp: couponQuote.discountEgp,
    });
    if (redemptionError) {
      console.error('coupon redemption reservation failed', redemptionError.message);
      // The API call has not succeeded yet and no payment can exist for this
      // brand-new order, so remove it rather than leaving a phantom cancelled
      // order behind after a coupon race/expiry.
      await supabase.from('orders').delete().eq('id', order.id);
      const errMsg = redemptionError.message ?? '';
      if (errMsg.includes('coupon_email_mismatch')) {
        return NextResponse.json({ error: 'This coupon is tied to a different email address.' }, { status: 400 });
      }
      if (errMsg.includes('coupon_usage_limit') || errMsg.includes('coupon_customer_limit')) {
        return NextResponse.json({ error: 'This coupon has already been used.' }, { status: 409 });
      }
      return NextResponse.json({ error: 'This coupon could not be reserved. Please refresh and try again.' }, { status: 409 });
    }
  }

  if (referrerCustomerId && normalizedReferralCode) {
    const { error: referralError } = await supabase.from('referrals').insert({
      referrer_customer_id: referrerCustomerId,
      referred_order_id: order.id,
      referral_code: normalizedReferralCode,
      status: 'pending',
    });
    if (referralError) console.error('referral tracking insert failed', referralError.message);
  }

  const { error: analyticsError } = await supabase.from('analytics_events').insert({ event_type: 'order_created', order_id: order.id, product_id: product.id, path: '/api/orders' });
  if (analyticsError) console.error('order analytics insert failed', analyticsError.message);

  // Notification attempts are awaited so serverless runtimes cannot terminate them
  // after the response. Provider failures are logged by notify() and do not fail the order.
  // The order-created email includes a high-entropy tracking link
  // (/orders/track/<token>) as a safer alternative to guessing at
  // order-number + email, which is enumerable since order numbers are
  // sequential per day.
  await notify({
    type: 'order_created',
    to: input.customer_email,
    orderNumber: order.order_number,
    trackingToken: order.guest_token,
  });
  if (settings.support_email) {
    await notify({ type: 'admin_new_order', to: settings.support_email, orderNumber: order.order_number });
  }

  return NextResponse.json({
    order_number: order.order_number,
    total_egp: order.total_egp,
    guest_token: order.guest_token,
    subtotal_egp: subtotalEgp,
    discount_egp: couponQuote.discountEgp,
    coupon_code: couponQuote.code ?? null,
    product_variant_id: selectedVariant?.id ?? null,
    product_variant_name: selectedVariant?.name ?? null,
    unit_price_egp: unitPriceEgp,
    account_type: resolvedAccountType,
    customer_email: input.customer_email,
    payment_method: input.payment_method,
    payment_recipient: paymentRecipient,
    payment_link: paymentLink,
  });
}
