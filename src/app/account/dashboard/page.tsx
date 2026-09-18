import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { OrderStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false, follow: false } };

interface OrderRow { order_number: string; status: OrderStatus; total_egp: number; created_at: string; product_variant_name: string | null; product: { name: string } | null; }

export default async function AccountDashboardPage() {
  const supabase = await createClient();
  const [{ data: orderData, error: ordersError }, { count: supportCount }] = await Promise.all([
    supabase.from('orders').select('order_number, status, total_egp, created_at, product_variant_name, product:products(name)').order('created_at', { ascending: false }),
    supabase.from('support_tickets').select('id', { count: 'exact', head: true }),
  ]);
  const orders = (ordersError ? [] : (orderData as unknown as OrderRow[])) ?? [];
  const activeOrders = orders.filter(o => !['completed','cancelled','refunded'].includes(o.status)).length;
  const paidStatuses: OrderStatus[] = ['payment_confirmed', 'processing', 'fulfilled', 'completed'];
  const spent = orders.filter(o => paidStatuses.includes(o.status)).reduce((sum, order) => sum + Number(order.total_egp), 0);

  return (
    <div>
      <div><p className="text-2xl font-extrabold tracking-tight">Welcome back 👋</p><p className="mt-1 text-sm text-ink-soft">Track your orders, fulfillment, and support in one place.</p></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Orders" value={String(orders.length)} icon="▣" />
        <Stat label="Active Orders" value={String(activeOrders)} icon="◉" />
        <Stat label="Paid Order Value" value={formatEGP(spent)} icon="◈" />
        <Stat label="Support Tickets" value={String(supportCount ?? 0)} icon="?" />
      </div>

      <div className="mt-8 flex items-center justify-between"><p className="font-bold">Recent Orders</p><Link href="/account/dashboard/orders" className="text-xs font-semibold text-purple hover:underline">View all →</Link></div>
      {orders.length === 0 ? (
        <div className="card mt-4 p-8 text-center"><p className="text-sm text-ink-soft">You haven&apos;t placed any orders yet.</p><Link href="/services" className="btn-primary mt-4">Browse subscriptions</Link></div>
      ) : (
        <div className="card mt-4 overflow-hidden">
          {orders.slice(0,5).map(order => (
            <Link key={order.order_number} href={`/account/dashboard/orders/${order.order_number}`} className="flex items-center justify-between gap-3 border-b border-line p-4 last:border-b-0 hover:bg-paper-dim/60">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-pale text-purple">◈</div>
                <div className="min-w-0"><p className="truncate text-sm font-bold">{order.product?.name ?? '—'}</p>{order.product_variant_name && <p className="truncate text-[10px] font-semibold text-purple">{order.product_variant_name}</p>}<p className="text-[10px] text-ink-soft">{order.order_number} · {formatDate(order.created_at)}</p></div>
              </div>
              <div className="flex items-center gap-4"><span className="hidden text-xs font-semibold sm:block">{formatEGP(order.total_egp)}</span><StatusBadge status={order.status} /></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({label,value,icon}:{label:string;value:string;icon:string}) {
  return <div className="card flex items-center justify-between p-5"><div><p className="text-[10px] text-ink-soft">{label}</p><p className="mt-2 text-lg font-extrabold">{value}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-pale text-purple">{icon}</div></div>;
}
