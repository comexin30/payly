import Link from 'next/link';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { CUSTOMER_ACCOUNT_TYPE_LABEL, CustomerAccountType, FULFILLMENT_METHOD_LABEL, FulfillmentMethod, OrderStatus, PublicFulfillment } from '@/lib/types';
import { FulfillmentActions } from '@/components/FulfillmentActions';

export interface PublicOrderView {
  order_number: string;
  status: OrderStatus;
  quantity: number;
  total_egp: number;
  product_variant_name?: string | null;
  unit_price_egp?: number;
  account_type?: CustomerAccountType | null;
  payment_method: string | null;
  created_at: string;
  product: { name: string; slug: string; image_url: string | null } | null;
  order_status_history: { status: OrderStatus; created_at: string; note: string | null }[];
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
          <p className="text-xs font-medium text-ink-muted">Order</p>
          <h1 className="mt-0.5 font-display text-3xl font-semibold tracking-[-0.025em] text-ink tabular">{order.order_number}</h1>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {order.status === 'pending_payment' && trackingToken && (
        <div className="mt-7 rounded-xl border border-accent/25 bg-accent-pale/45 p-5">
          <p className="font-semibold text-ink">Payment is still needed</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">
            Continue to the payment page to view the saved InstaPay or Telda instructions and submit your transfer reference.
          </p>
          <Link href={`/checkout/confirm/${order.order_number}?token=${encodeURIComponent(trackingToken)}`} className="btn-primary mt-4">
            Continue payment
          </Link>
        </div>
      )}
      {order.status === 'payment_verification' && (
        <div className="mt-7 rounded-xl border border-gold/25 bg-gold-light p-4 text-sm text-gold">
          Your payment submission is waiting for manual verification. You do not need to submit it again.
        </div>
      )}

      <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
        <Row label="Subscription" value={order.product?.name ?? '—'} />
        {order.product_variant_name && <Row label="Plan" value={order.product_variant_name} />}
        {order.account_type && <Row label="Account setup" value={CUSTOMER_ACCOUNT_TYPE_LABEL[order.account_type]} />}
        <Row label="Quantity" value={String(order.quantity)} tabular />
        <Row label="Total" value={formatEGP(order.total_egp)} tabular />
        <Row label="Payment method" value={order.payment_method ?? '—'} />
        <Row label="Placed" value={formatDate(order.created_at)} tabular />
      </dl>

      {showFulfillment && (
        <div className="card mt-8 p-5">
          <p className="font-semibold text-ink">Your access details</p>
          {fulfillment?.method && (
            <p className="mt-1 text-xs font-medium text-ink-muted">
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
          <p className="font-semibold text-ink">Order history</p>
          <ul className="mt-4 space-y-5 border-l border-line pl-5">
            {history.map((entry, i) => (
              <li key={i} className="relative text-sm">
                <span className="absolute -left-[24.5px] top-1.5 h-2 w-2 rounded-full bg-accent" />
                <StatusBadge status={entry.status} />
                <p className="mt-1.5 text-xs text-ink-muted tabular">{formatDate(entry.created_at)}</p>
                {entry.note && <p className="mt-1 text-xs text-ink-soft">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-10 text-sm text-ink-soft">
        Questions about this order?{' '}
        <Link href="/support" className="font-semibold text-accent hover:underline">
          Contact support
        </Link>
        .
      </p>
    </div>
  );
}

function Row({ label, value, tabular = false }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-3.5">
      <dt className="text-ink-soft">{label}</dt>
      <dd className={`font-medium capitalize text-ink ${tabular ? 'tabular' : ''}`}>{value}</dd>
    </div>
  );
}
