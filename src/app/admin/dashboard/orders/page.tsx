import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { OrderRow } from '@/components/admin/OrderRow';
import { Fulfillment, Order, OrderStatus, Payment, PaymentMethod, Product, RefundRecord } from '@/lib/types';
import { cairoDayBoundaryUtc } from '@/lib/timezone';
import { ORDER_STATUSES } from '@/lib/orderStatus';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Orders', robots: { index: false, follow: false } };
const PAGE_SIZE = 25;

type SearchParams = { q?: string; status?: string; method?: string; from?: string; to?: string; page?: string };

function cleanSearch(value: string) { return value.replace(/[%_,()]/g, ' ').replace(/\s+/g, ' ').trim(); }
function pageHref(params: SearchParams, page: number) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && k !== 'page') qs.set(k, v);
  if (page > 1) qs.set('page', String(page));
  return `/admin/dashboard/orders${qs.toString() ? `?${qs}` : ''}`;
}

async function getOrders(params: SearchParams) {
  const supabase = createAdminClient();
  const q = cleanSearch((params.q ?? '').slice(0, 120));
  const status = ORDER_STATUSES.includes(params.status as OrderStatus) ? params.status as OrderStatus : undefined;
  const method = ['instapay', 'telda'].includes(params.method ?? '') ? params.method as PaymentMethod : undefined;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const fromIndex = (page - 1) * PAGE_SIZE;
  const toIndex = fromIndex + PAGE_SIZE - 1;

  let productIds: string[] = [];
  if (q) {
    const { data: productMatches } = await supabase.from('products').select('id').ilike('name', `%${q}%`).limit(50);
    productIds = (productMatches ?? []).map((p) => p.id);
  }

  let query = supabase
    .from('orders')
    .select('*, product:products(name), payments(*), fulfillments(*), refunds(*)', { count: 'exact' });

  if (q) {
    const clauses = [
      `order_number.ilike.%${q}%`,
      `customer_name.ilike.%${q}%`,
      `customer_email.ilike.%${q}%`,
      `customer_whatsapp.ilike.%${q}%`,
      `product_variant_name.ilike.%${q}%`,
    ];
    if (productIds.length) clauses.push(`product_id.in.(${productIds.join(',')})`);
    query = query.or(clauses.join(','));
  }
  if (status) query = query.eq('status', status);
  if (method) query = query.eq('payment_method', method);
  if (params.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from)) query = query.gte('created_at', cairoDayBoundaryUtc(params.from, false));
  if (params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to)) query = query.lte('created_at', cairoDayBoundaryUtc(params.to, true));

  const { data, error, count } = await query.order('created_at', { ascending: false }).range(fromIndex, toIndex);
  if (error) console.error('admin orders list', error.message);
  const total = count ?? 0;
  return {
    orders: (data ?? []) as (Order & { product: Pick<Product, 'name'>; payments: Payment[]; fulfillments: Fulfillment[]; refunds: RefundRecord[] })[],
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
  };
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { orders, page, pages, total } = await getOrders(params);

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Orders</h1>
      <p className="mt-2 text-sm leading-6 text-ink-soft">
        Click any order number to inspect payment screenshots, reject transfers, or add delivery details. Use the status menu or Verify button to advance orders cleanly through each step.
      </p>

      <form className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
        <label className="xl:col-span-2 text-xs text-ink-soft">Search
          <input name="q" defaultValue={params.q} placeholder="Order, customer, email, WhatsApp, product or plan…" className="input mt-1 py-2 text-xs" />
        </label>
        <label className="text-xs text-ink-soft">Status
          <select name="status" defaultValue={params.status ?? ''} className="input mt-1 py-2 text-xs"><option value="">All</option>{ORDER_STATUSES.map(s => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select>
        </label>
        <label className="text-xs text-ink-soft">Payment
          <select name="method" defaultValue={params.method ?? ''} className="input mt-1 py-2 text-xs"><option value="">All</option><option value="instapay">InstaPay</option><option value="telda">Telda</option></select>
        </label>
        <label className="text-xs text-ink-soft">From<input name="from" type="date" defaultValue={params.from} className="input mt-1 py-2 text-xs" /></label>
        <label className="text-xs text-ink-soft">To<input name="to" type="date" defaultValue={params.to} className="input mt-1 py-2 text-xs" /></label>
        <div className="flex gap-2 sm:col-span-2 xl:col-span-6"><button className="btn-primary py-2 text-xs">Apply filters</button><Link href="/admin/dashboard/orders" className="btn-secondary py-2 text-xs">Clear</Link></div>
      </form>

      <div className="mt-5 flex items-center justify-between gap-3"><p className="text-xs text-ink-soft">{total} total orders · page {page} of {pages}</p><div className="flex gap-2">{page > 1 && <Link href={pageHref(params, page-1)} className="btn-secondary py-2 text-xs">← Previous</Link>}{page < pages && <Link href={pageHref(params, page+1)} className="btn-secondary py-2 text-xs">Next →</Link>}</div></div>

      <div className="mt-4 rounded-xl border border-line md:overflow-x-auto">
        <table className="w-full text-sm md:min-w-[760px]">
          <thead className="hidden bg-paper-dim text-left text-xs uppercase tracking-wide text-ink-soft md:table-header-group">
            <tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="block divide-y divide-line md:table-row-group">
            {orders.map(order => <OrderRow key={order.id} order={order} />)}
            {orders.length === 0 && <tr className="block md:table-row"><td colSpan={6} className="block px-4 py-8 text-center text-ink-soft md:table-cell">No orders match these filters.</td></tr>}
          </tbody>
        </table>
      </div>

      {pages > 1 && <div className="mt-4 flex justify-end gap-2">{page > 1 && <Link href={pageHref(params, page-1)} className="btn-secondary py-2 text-xs">← Previous</Link>}{page < pages && <Link href={pageHref(params, page+1)} className="btn-secondary py-2 text-xs">Next →</Link>}</div>}
    </div>
  );
}
