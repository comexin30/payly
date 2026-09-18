import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDate, formatEGP } from '@/lib/format';
import { OrderStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'My orders', robots: { index: false, follow: false } };

interface Row { order_number: string; status: OrderStatus; quantity: number; total_egp: number; created_at: string; product_variant_name: string | null; product: { name: string } | null; }

export default async function AccountOrdersPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from('orders').select('order_number, status, quantity, total_egp, created_at, product_variant_name, product:products(name)').order('created_at', { ascending: false });
  const orders = (error ? [] : data as unknown as Row[]) ?? [];
  return (
    <div>
      <div className="flex items-end justify-between gap-3"><div><h1 className="text-xl font-extrabold">My orders</h1><p className="mt-1 text-sm text-ink-soft">Every subscription order linked to your account.</p></div><Link href="/services" className="btn-primary py-2 text-xs">Browse subscriptions</Link></div>
      {orders.length === 0 ? <div className="card mt-5 p-8 text-center text-sm text-ink-soft">No orders yet.</div> : (
        <div className="mt-5 space-y-3">
          {orders.map(order => <Link key={order.order_number} href={`/account/dashboard/orders/${order.order_number}`} className="card flex flex-col gap-3 p-4 transition hover:border-purple/30 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="font-bold">{order.product?.name ?? 'Subscription'}</p>{order.product_variant_name && <p className="mt-0.5 text-xs font-semibold text-purple">{order.product_variant_name}</p>}<p className="mt-1 text-xs text-ink-soft">{order.order_number} · Qty {order.quantity} · {formatDate(order.created_at)}</p></div>
            <div className="flex items-center justify-between gap-4 sm:justify-end"><span className="font-semibold">{formatEGP(order.total_egp)}</span><StatusBadge status={order.status} /></div>
          </Link>)}
        </div>
      )}
    </div>
  );
}
