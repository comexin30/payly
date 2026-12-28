import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDate, formatEGP } from '@/lib/format';
import { CustomerAccountType, OrderStatus } from '@/lib/types';
import { getServerLocale } from '@/lib/i18n/server';
import { translateAccountType } from '@/lib/i18n/messages';

export const metadata: Metadata = { title: 'My orders', robots: { index: false, follow: false } };

interface Row {
  order_number: string;
  status: OrderStatus;
  quantity: number;
  total_egp: number;
  created_at: string;
  product_variant_name: string | null;
  account_type?: CustomerAccountType | null;
  product: { name: string } | null;
}

export default async function AccountOrdersPage() {
  const [supabase, locale] = await Promise.all([createClient(), getServerLocale()]);
  const isAr = locale === 'ar';
  let { data, error } = await supabase
    .from('orders')
    .select('order_number, status, quantity, total_egp, created_at, product_variant_name, account_type, product:products(name)')
    .order('created_at', { ascending: false });
  if (error && (error as { code?: string }).code === '42703') {
    const retry = await supabase
      .from('orders')
      .select('order_number, status, quantity, total_egp, created_at, product_variant_name, product:products(name)')
      .order('created_at', { ascending: false });
    data = retry.data ? retry.data.map((row) => ({ ...row, account_type: null })) : null;
    error = retry.error;
  }
  const orders = (error ? [] : (data as unknown as Row[])) ?? [];
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
            {isAr ? 'طلباتي' : 'My orders'}
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {isAr ? 'كل طلبات الاشتراكات المربوطة بحسابك.' : 'Every subscription order linked to your account.'}
          </p>
        </div>
        <Link href="/services" className="btn-primary py-2 text-xs">
          {isAr ? 'تصفح الاشتراكات' : 'Browse subscriptions'}
        </Link>
      </div>
      {orders.length === 0 ? (
        <div className="card mt-5 p-8 text-center text-sm text-ink-soft">
          {isAr ? 'لسه مفيش طلبات.' : 'No orders yet.'}
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {orders.map((order) => (
            <Link
              key={order.order_number}
              href={`/account/dashboard/orders/${order.order_number}`}
              className="card premium-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-semibold text-ink">{order.product?.name ?? (isAr ? 'اشتراك' : 'Subscription')}</p>
                {order.product_variant_name && <p className="mt-0.5 text-xs font-medium text-accent">{order.product_variant_name}</p>}
                {order.account_type && <p className="mt-0.5 text-[11px] text-ink-soft">{translateAccountType(order.account_type, locale)}</p>}
                <p className="mt-1 text-xs text-ink-muted tabular">
                  {order.order_number} — {isAr ? `الكمية ${order.quantity}` : `Qty ${order.quantity}`} — {formatDate(order.created_at, locale)}
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <span className="font-semibold text-ink tabular">{formatEGP(order.total_egp, locale)}</span>
                <StatusBadge status={order.status} locale={locale} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
