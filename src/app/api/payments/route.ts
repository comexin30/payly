import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { notify } from '@/lib/notifications';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { validateImageUpload } from '@/lib/imageValidation';
import { getSettings } from '@/lib/settings';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_CHARS = /[\x00-\x1f\x7f]/;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`payment-submit:${ip}`, 10, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Invalid form submission.' }, { status: 400 });

  const orderNumber = String(form.get('order_number') ?? '').trim();
  const guestToken = String(form.get('guest_token') ?? '').trim();
  const transactionReference = String(form.get('transaction_reference') ?? '').trim();
  const screenshot = form.get('screenshot');

  if (!orderNumber || !UUID_RE.test(guestToken)) {
    return NextResponse.json({ error: 'This payment link is missing valid order access details.' }, { status: 400 });
  }
  if (
    transactionReference.length < 3 ||
    transactionReference.length > 120 ||
    CONTROL_CHARS.test(transactionReference)
  ) {
    return NextResponse.json({ error: 'Please enter a valid transaction/reference ID.' }, { status: 400 });
  }

  const supabase = createAdminClient();
  let orderQuery = supabase
    .from('orders')
    .select('id, order_number, guest_token, customer_email, total_egp, payment_method, status')
    .eq('order_number', orderNumber);
  orderQuery = orderQuery.eq('guest_token', guestToken);

  const { data: order, error: orderError } = await orderQuery.maybeSingle();
  if (orderError || !order) {
    return NextResponse.json({ error: 'Order not found for this payment link.' }, { status: 404 });
  }
  if (order.status !== 'pending_payment') {
    return NextResponse.json({ error: 'This order is not currently waiting for a payment submission.' }, { status: 409 });
  }

  const authoritativeAmount = Number(order.total_egp);
  if (!Number.isFinite(authoritativeAmount) || authoritativeAmount < 1) {
    return NextResponse.json({ error: 'This order has an invalid payable total. Please contact support.' }, { status: 409 });
  }

  let screenshotPath: string | null = null;
  if (screenshot instanceof File && screenshot.size > 0) {
    const validated = await validateImageUpload(screenshot);
    if ('error' in validated) return NextResponse.json({ error: validated.error }, { status: 400 });

    const path = `${order.id}/${crypto.randomUUID()}.${validated.extension}`;
    const { error: uploadError } = await supabase.storage
      .from('payment-screenshots')
      .upload(path, validated.buffer, { contentType: screenshot.type, upsert: false });
    if (uploadError) {
      console.error('screenshot upload failed', uploadError.message);
      return NextResponse.json({ error: 'Could not upload the screenshot. Please try again.' }, { status: 500 });
    }
    screenshotPath = path;
  }

  const { data: updatedOrder, error: rpcError } = await supabase
    .rpc('submit_payment', {
      p_order_number: order.order_number,
      p_email: order.customer_email,
      p_method: order.payment_method,
      p_submitted_amount_egp: authoritativeAmount,
      p_transaction_reference: transactionReference,
      p_screenshot_path: screenshotPath,
    })
    .single();

  if (rpcError || !updatedOrder) {
    const message = rpcError?.message ?? '';
    console.error('submit_payment failed', message);
    if (screenshotPath) {
      await supabase.storage.from('payment-screenshots').remove([screenshotPath])
        .catch((cleanupErr) => console.error('failed to clean up orphaned screenshot', cleanupErr));
    }

    if ((rpcError as { code?: string } | undefined)?.code === '23505') {
      return NextResponse.json({ error: 'This transaction reference has already been submitted.' }, { status: 409 });
    }
    if (message.includes('duplicate_active_payment')) {
      return NextResponse.json({ error: 'A payment for this order is already pending review or has been verified.' }, { status: 409 });
    }
    if (message.includes('payment_method_disabled')) {
      return NextResponse.json({ error: 'This payment method is temporarily unavailable. Contact support.' }, { status: 409 });
    }
    if (message.includes('order_not_payable')) {
      return NextResponse.json({ error: 'This order can no longer accept a payment submission.' }, { status: 409 });
    }
    if (message.includes('invalid_reference') || message.includes('invalid_amount')) {
      return NextResponse.json({ error: 'Please check the payment reference and try again.' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Could not submit your payment. Please try again.' }, { status: 400 });
  }

  await supabase.from('analytics_events').insert({ event_type: 'payment_submitted', order_id: order.id, path: '/api/payments' });
  await notify({ type: 'payment_submitted', to: order.customer_email, orderNumber: order.order_number });
  const settings = await getSettings();
  if (settings.support_email) {
    await notify({ type: 'admin_payment_submitted', to: settings.support_email, orderNumber: order.order_number });
  }

  return NextResponse.json({ ok: true, tracking_token: order.guest_token });
}
