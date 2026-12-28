import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { Order } from '@/lib/types';
import { cairoDayBoundaryUtc } from '@/lib/timezone';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin overview', robots: { index: false, follow: false } };

async function getOverview() {
  const supabase = createAdminClient();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const todayStart = cairoDayBoundaryUtc(today, false);
  const [
    { count: totalOrders }, { count: pendingVerification }, { count: pendingFulfillment },
    { data: recentOrders }, { data: revenueRows }, { data: topRows }, { data: tickets }, { data: todayRows },
  ] = await Promise.all([
    supabase.from('orders').select('id', { count: 'exact', head: true }),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'payment_verification'),
    supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['payment_confirmed', 'processing']),
    supabase.from('orders').select('*, product:products(name)').order('created_at', { ascending: false }).limit(8),
    supabase.from('orders').select('total_egp,status').in('status', ['payment_confirmed', 'processing', 'fulfilled', 'completed', 'refunded']),
    supabase.from('orders').select('product_id,status,total_egp,product:products(name)').in('status', ['payment_confirmed','processing','fulfilled','completed']).limit(5000),
    supabase.from('support_tickets').select('id,name,email,status,created_at', { count: 'exact' }).in('status', ['open','in_progress']).order('created_at',{ascending:false}).limit(4),
    supabase.from('orders').select('id,total_egp,status').gte('created_at', todayStart),
  ]);

  const confirmed = (revenueRows ?? []).reduce((sum, row) => sum + Number(row.total_egp), 0);
  const refunded = (revenueRows ?? []).filter(r => r.status === 'refunded').reduce((sum, row) => sum + Number(row.total_egp), 0);
  const revenue = confirmed - refunded;
  const top = new Map<string, { orders: number; revenue: number }>();
  for (const row of topRows ?? []) {
    const name = (row.product as { name?: string } | null)?.name ?? 'Unknown';
    const value = top.get(name) ?? { orders: 0, revenue: 0 };
    value.orders += 1; value.revenue += Number(row.total_egp); top.set(name, value);
  }
  const topServices = [...top.entries()].sort((a,b)=>b[1].orders-a[1].orders).slice(0,5);
  const todayOrders = (todayRows ?? []).length;
  const todayRevenue = (todayRows ?? []).filter(r => ['payment_confirmed','processing','fulfilled','completed'].includes(r.status)).reduce((s,r)=>s+Number(r.total_egp),0);

  return { totalOrders: totalOrders ?? 0, pendingVerification: pendingVerification ?? 0, pendingFulfillment: pendingFulfillment ?? 0, revenue, recentOrders: (recentOrders ?? []) as Order[], topServices, tickets: tickets ?? [], todayOrders, todayRevenue };
}

export default async function AdminOverviewPage() {
  const data = await getOverview();
  return (
    <div>
      <div><h1 className="page-title">Admin dashboard</h1><p className="mt-1 text-sm text-ink-soft">Live operational data—no placeholder growth percentages.</p></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total orders" value={String(data.totalOrders)} hint={`${data.todayOrders} placed today`} />
        <Stat label="Net confirmed revenue" value={formatEGP(data.revenue)} hint={`${formatEGP(data.todayRevenue)} confirmed today`} />
        <Stat label="Payments to verify" value={String(data.pendingVerification)} hint="Manual review required" />
        <Stat label="Awaiting fulfillment" value={String(data.pendingFulfillment)} hint="Paid orders needing delivery" />
      </div>
      <div className="mt-7 grid gap-5 xl:grid-cols-[1.35fr_.85fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-5"><p className="font-semibold text-ink">Recent orders</p><Link href="/admin/dashboard/orders" className="text-xs font-semibold text-accent hover:underline">View all</Link></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-xs"><thead className="bg-recessed/70 text-left text-[11px] font-medium text-ink-soft"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Placed</th></tr></thead><tbody className="divide-y divide-line">{data.recentOrders.map(order => <tr key={order.id} className="hover:bg-recessed/35"><td className="px-4 py-3 font-semibold text-ink tabular">{order.order_number}</td><td className="px-4 py-3 text-ink-soft"><span>{order.product?.name ?? '—'}</span>{order.product_variant_name && <span className="mt-0.5 block text-[11px] font-medium text-accent">{order.product_variant_name}</span>}{order.account_type && <span className="mt-1 inline-flex rounded border border-accent/25 bg-accent-pale px-1.5 py-0.5 text-[10px] font-semibold text-accent-bright">{order.account_type === 'new' ? 'New account' : 'Existing account'}</span>}</td><td className="px-4 py-3 font-semibold text-ink tabular">{formatEGP(order.total_egp)}</td><td className="px-4 py-3"><StatusBadge status={order.status} /></td><td className="px-4 py-3 text-ink-muted tabular">{formatDate(order.created_at)}</td></tr>)}{data.recentOrders.length===0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-soft">No orders yet.</td></tr>}</tbody></table></div>
        </div>
        <div className="card p-5"><p className="font-semibold text-ink">Top subscriptions</p><div className="mt-5 space-y-4">{data.topServices.map(([name,stats])=><div key={name} className="flex items-center justify-between gap-3 text-xs"><div><p className="font-medium text-ink">{name}</p><p className="text-[11px] text-ink-muted tabular">{formatEGP(stats.revenue)}</p></div><span className="rounded-md bg-accent-pale px-2 py-1 font-semibold text-accent-ink tabular">{stats.orders} orders</span></div>)}{data.topServices.length===0&&<p className="text-xs text-ink-soft">No confirmed sales yet.</p>}</div></div>
      </div>
      <div className="card mt-5 overflow-hidden"><div className="flex items-center justify-between border-b border-line p-5"><p className="font-semibold text-ink">Support needing attention</p><Link href="/admin/dashboard/support" className="text-xs font-semibold text-accent hover:underline">Open support</Link></div><div className="divide-y divide-line">{data.tickets.map(t=><div key={t.id} className="p-4 text-xs"><p className="font-semibold text-ink">{t.name} · {t.status.replace('_',' ')}</p><p className="mt-1 text-ink-soft tabular">{t.email} · {formatDate(t.created_at)}</p></div>)}{data.tickets.length===0&&<p className="p-5 text-xs text-ink-soft">No open support tickets.</p>}</div></div>
    </div>
  );
}

function Stat({label,value,hint}:{label:string;value:string;hint?:string}) { return <div className="card p-5"><p className="text-xs font-medium text-ink-muted">{label}</p><p className="mt-2 text-2xl font-bold tracking-tight text-ink tabular">{value}</p>{hint && <p className="mt-1.5 text-xs text-ink-soft tabular">{hint}</p>}</div>; }
