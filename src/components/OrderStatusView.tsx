import Link from 'next/link';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { FULFILLMENT_METHOD_LABEL, FulfillmentMethod, OrderStatus, PublicFulfillment } from '@/lib/types';
import { FulfillmentActions } from '@/components/FulfillmentActions';

export interface PublicOrderView {
  order_number: string;
  status: OrderStatus;
  quantity: number;
  total_egp: number;
  product_variant_name?: string | null;
  unit_price_egp?: number;
  payment_method: string | null;
  created_at: string;
  product: { name: string; slug: string; image_url: string | null } | null;
  order_status_history: { status: OrderStatus; created_at: string; note: string | null }[];
  // Optional — only present where the caller explicitly selected
  // customer-safe fulfillment columns (never admin_notes; see the
  // fulfillments RLS comment in supabase/migrations/0005_fulfillment.sql).
  fulfillments?: PublicFulfillment[];
}

export function OrderStatusView({ order, trackingToken }: { order: PublicOrderView; trackingToken?: string }) {
  const history = [...order.order_status_history].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const fulfillment = order.fulfillments?.[0];
  const showFulfillment =
    ['fulfilled', 'completed'].includes(order.status) &&
    fulfillment &&
    (fulfillment.delivery_details || fulfillment.customer_instructions);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Order</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{order.order_number}</h1>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {order.status === 'pending_payment' && trackingToken && (
        <div className="mt-7 rounded-2xl border border-purple/15 bg-gradient-to-r from-purple-pale/70 via-white to-[#eef7ff] p-5 shadow-card">
          <p className="font-extrabold text-ink">Payment is still needed</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">Continue to the secure payment page to see the saved InstaPay/Telda instructions and submit or resubmit your transfer reference.</p>
          <Link href={`/checkout/confirm/${order.order_number}?token=${encodeURIComponent(trackingToken)}`} className="btn-primary mt-4">Continue payment</Link>
        </div>
      )}
      {order.status === 'payment_verification' && (
        <div className="mt-7 rounded-xl border border-gold/20 bg-gold-light/55 p-4 text-sm text-[#725314]">Your payment submission is waiting for manual verification. You do not need to submit it again.</div>
      )}

      <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
        <Row label="Subscription" value={order.product?.name ?? '—'} />
        {order.product_variant_name && <Row label="Plan" value={order.product_variant_name} />}
        <Row label="Quantity" value={String(order.quantity)} />
        <Row label="Total" value={formatEGP(order.total_egp)} />
        <Row label="Payment method" value={order.payment_method ?? '—'} />
        <Row label="Placed" value={formatDate(order.created_at)} />
      </dl>

      {showFulfillment && (
        <div className="mt-10 card p-5">
          <p className="font-medium text-ink">Your access details</p>
          {fulfillment?.method && (
            <p className="mt-1 text-xs uppercase tracking-wide text-ink-soft">
              {FULFILLMENT_METHOD_LABEL[fulfillment.method as FulfillmentMethod]}
            </p>
          )}
          {fulfillment?.delivery_details && (
            <>
              <p className="mt-3 break-words text-sm text-ink">{fulfillment.delivery_details}</p>
              <FulfillmentActions value={fulfillment.delivery_details} />
            </>
          )}
          {fulfillment?.customer_instructions && (
            <p className="mt-3 text-sm text-ink-soft">{fulfillment.customer_instructions}</p>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-10">
          <p className="font-medium text-ink">Order history</p>
          <ul className="mt-4 space-y-4 border-l border-line pl-5">
            {history.map((entry, i) => (
              <li key={i} className="relative text-sm">
                <span className="absolute -left-[23px] top-1 h-2 w-2 rounded-full bg-emerald" />
                <StatusBadge status={entry.status} />
                <p className="mt-1 text-xs text-ink-soft">{formatDate(entry.created_at)}</p>
                {entry.note && <p className="mt-1 text-xs text-ink-soft">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-10 text-sm text-ink-soft">
        Questions about this order?{' '}
        <Link href="/support" className="text-emerald-dark hover:underline">
          Contact support
        </Link>
        .
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="capitalize text-ink">{value}</dd>
    </div>
  );
}
