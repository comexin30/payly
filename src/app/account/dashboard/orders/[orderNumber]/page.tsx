import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { OrderStatusView, PublicOrderView } from '@/components/OrderStatusView';
import { ReviewForm } from '@/components/account/ReviewForm';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Order details', robots: { index: false, follow: false } };

export default async function AccountOrderDetailPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const [{ orderNumber }, supabase, locale] = await Promise.all([params, createClient(), getServerLocale()]);
  const isAr = locale === 'ar';

  let { data: order, error } = await supabase
    .from('orders')
    .select(
      'order_number, guest_token, status, quantity, total_egp, payment_method, account_type, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
    )
    .eq('order_number', orderNumber)
    .maybeSingle();

  if (error && (error as { code?: string }).code === '42703') {
    const retry = await supabase
      .from('orders')
      .select(
        'order_number, guest_token, status, quantity, total_egp, payment_method, created_at, product_variant_name, unit_price_egp, product:products(name, slug, image_url), order_status_history(status, created_at, note), fulfillments(method, delivery_details, customer_instructions, fulfilled_at)'
      )
      .eq('order_number', orderNumber)
      .maybeSingle();
    order = retry.data ? { ...retry.data, account_type: null } : null;
    error = retry.error;
  }

  if (!order) {
    return (
      <div className="text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">
          {isAr ? 'الطلب مش موجود' : 'Order not found'}
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          {isAr
            ? 'الطلب ده مش موجود أو مش مربوط بحسابك.'
            : "This order doesn't exist, or isn't associated with your account."}
        </p>
        <Link href="/account/dashboard" className="mt-6 inline-block text-sm font-semibold text-accent hover:underline">
          {isAr ? 'الرجوع لطلباتي' : 'Back to my orders'}
        </Link>
      </div>
    );
  }

  return (
    <>
      <OrderStatusView
        order={order as unknown as PublicOrderView}
        trackingToken={(order as { guest_token?: string }).guest_token}
        locale={locale}
      />
      {['fulfilled', 'completed'].includes((order as { status: string }).status) && <ReviewForm orderNumber={orderNumber} />}
    </>
  );
}
