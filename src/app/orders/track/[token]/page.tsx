import Link from 'next/link';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { createAdminClient } from '@/lib/supabase/admin';
import { OrderStatusView, PublicOrderView } from '@/components/OrderStatusView';
import { checkRateLimit, getIpFromHeaders } from '@/lib/rateLimit';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Order status', robots: { index: false, follow: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getOrderByToken(token: string) {
  if (!UUID_RE.test(token)) return { order: null, rateLimited: false };

  // This page renders server-side directly from the service-role client
  // (needed because guest visitors have no session), which previously
  // bypassed rate limiting entirely — unlike /api/orders/track/[token],
  // which is limited per IP. Route it through the same limiter, failing
  // CLOSED (as this is a sensitive, enumeration-prone lookup) so a broken
  // limiter can't become a way to scrape guest tokens at unlimited rate.
  const ip = getIpFromHeaders(await headers());
  const rl = await checkRateLimit(`order-track-page:${ip}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return { order: null, rateLimited: true };

  const supabase = createAdminClient();
  let { data, error } = await supabase
    .from('orders')
    .select(
      'order_number, status, quantity, total_egp, payment_method, account_type, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
    )
    .eq('guest_token', token)
    .maybeSingle();
  if (error && (error as { code?: string }).code === '42703') {
    const retry = await supabase
      .from('orders')
      .select(
        'order_number, status, quantity, total_egp, payment_method, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
      )
      .eq('guest_token', token)
      .maybeSingle();
    data = retry.data ? { ...retry.data, account_type: null } : null;
    error = retry.error;
  }
  return { order: data as PublicOrderView | null, rateLimited: false };
}

export default async function OrderTrackPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, locale] = await Promise.all([params, getServerLocale()]);
  const isAr = locale === 'ar';
  const { order, rateLimited } = await getOrderByToken(token);

  if (rateLimited) {
    return (
      <div className="container-page py-14 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">
          {isAr ? 'محاولات كتير جداً' : 'Too many requests'}
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          {isAr ? 'استنى شوية وجرب تفتح الرابط تاني.' : 'Please wait a moment and try this link again.'}
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container-page py-14 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">
          {isAr ? 'الطلب مش موجود' : 'Order not found'}
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          {isAr ? 'رابط التتبع ده غير صحيح أو انتهت صلاحيته.' : 'This tracking link is invalid or has expired.'}
        </p>
        <Link href="/orders" className="mt-6 inline-block text-sm font-semibold text-accent hover:underline">
          {isAr ? 'ابحث برقم الطلب بدلاً من ذلك' : 'Look up by order number instead'}
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-14">
      <OrderStatusView order={order} trackingToken={token} locale={locale} />
    </div>
  );
}
