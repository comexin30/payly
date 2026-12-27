import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { OrderStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false, follow: false } };

interface OrderRow {
  order_number: string;
  status: OrderStatus;
  total_egp: number;
  created_at: string;
  product_variant_name: string | null;
  product: { name: string } | null;
}

export default async function AccountDashboardPage() {
  const supabase = await createClient();
  const [{ data: orderData, error: ordersError }, { count: supportCount }] = await Promise.all([
    supabase
      .from('orders')
      .select('order_number, status, total_egp, created_at, product_variant_name, product:products(name)')
      .order('created_at', { ascending: false }),
    supabase.from('support_tickets').select('id', { count: 'exact', head: true }),
  ]);
  const orders = (ordersError ? [] : (orderData as unknown as OrderRow[])) ?? [];
  const activeOrders = orders.filter((o) => !['completed', 'cancelled', 'refunded'].includes(o.status)).length;
  const paidStatuses: OrderStatus[] = ['payment_confirmed', 'processing', 'fulfilled', 'completed'];
  const spent = orders.filter((o) => paidStatuses.includes(o.status)).reduce((sum, order) => sum + Number(order.total_egp), 0);

  return (
    <div>
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">Account overview</h1>
        <p className="mt-1 text-sm text-ink-soft">Track your orders, fulfillment, and support in one place.</p>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total orders" value={String(orders.length)} />
        <Stat label="Active orders" value={String(activeOrders)} />
        <Stat label="Paid order value" value={formatEGP(spent)} />
        <Stat label="Support tickets" value={String(supportCount ?? 0)} />
      </div>

      <div className="mt-8 flex items-center justify-between">
        <p className="text-sm font-semibold text-ink">Recent orders</p>
        <Link href="/account/dashboard/orders" className="text-xs font-semibold text-accent hover:underline">
          View all
        </Link>
      </div>
      {orders.length === 0 ? (
        <div className="card mt-4 p-8 text-center">
          <p className="text-sm text-ink-soft">You haven&apos;t placed any orders yet.</p>
          <Link href="/services" className="btn-primary mt-4">Browse subscriptions</Link>
        </div>
      ) : (
        <div className="card mt-4 overflow-hidden">
          {orders.slice(0, 5).map((order) => (
            <Link
              key={order.order_number}
              href={`/account/dashboard/orders/${order.order_number}`}
              className="flex items-center justify-between gap-3 border-b border-line p-4 transition last:border-b-0 hover:bg-recessed/45"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-accent-pale text-xs font-semibold text-accent-ink">
                  {(order.product?.name?.[0] ?? 'P').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{order.product?.name ?? '—'}</p>
                  {order.product_variant_name && (
                    <p className="truncate text-[11px] font-medium text-accent">{order.product_variant_name}</p>
                  )}
                  <p className="text-[11px] text-ink-muted tabular">{order.order_number} — {formatDate(order.created_at)}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="hidden text-xs font-semibold text-ink tabular sm:block">{formatEGP(order.total_egp)}</span>
                <StatusBadge status={order.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-2 text-xl font-bold tracking-tight text-ink tabular">{value}</p>
    </div>
  );
}
