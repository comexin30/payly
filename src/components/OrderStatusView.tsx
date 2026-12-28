import Link from 'next/link';
import { StatusBadge } from '@/components/StatusBadge';
import { formatEGP, formatDate } from '@/lib/format';
import { CustomerAccountType, FulfillmentMethod, OrderStatus, PublicFulfillment } from '@/lib/types';
import { FulfillmentActions } from '@/components/FulfillmentActions';
import { translateAccountType, translateFulfillmentMethod } from '@/lib/i18n/messages';
import type { Locale } from '@/lib/i18n/types';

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

export function OrderStatusView({
  order,
  trackingToken,
  locale = 'en',
}: {
  order: PublicOrderView;
  trackingToken?: string;
  locale?: Locale;
}) {
  const isAr = locale === 'ar';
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
          <p className="text-xs font-medium text-ink-muted">{isAr ? 'الطلب' : 'Order'}</p>
          <h1 className="mt-0.5 font-display text-3xl font-semibold tracking-[-0.025em] text-ink tabular">{order.order_number}</h1>
        </div>
        <StatusBadge status={order.status} locale={locale} />
      </div>

      {order.status === 'pending_payment' && trackingToken && (
        <div className="mt-7 rounded-xl border border-accent/25 bg-accent-pale/45 p-5">
          <p className="font-semibold text-ink">{isAr ? 'الطلب لسه مستني الدفع' : 'Payment is still needed'}</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">
            {isAr
              ? 'كمّل لصفحة الدفع عشان تشوف بيانات تحويل InstaPay أو Telda وتبعت رقم المرجع.'
              : 'Continue to the payment page to view the saved InstaPay or Telda instructions and submit your transfer reference.'}
          </p>
          <Link href={`/checkout/confirm/${order.order_number}?token=${encodeURIComponent(trackingToken)}`} className="btn-primary mt-4">
            {isAr ? 'كمّل الدفع' : 'Continue payment'}
          </Link>
        </div>
      )}
      {order.status === 'payment_verification' && (
        <div className="mt-7 rounded-xl border border-gold/25 bg-gold-light p-4 text-sm text-gold">
          {isAr
            ? 'إثبات التحويل وصلنا وحالياً بيتراجع يدوياً. مش محتاج تبعته تاني.'
            : 'Your payment submission is waiting for manual verification. You do not need to submit it again.'}
        </div>
      )}

      <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
        <Row label={isAr ? 'الاشتراك' : 'Subscription'} value={order.product?.name ?? '—'} />
        {order.product_variant_name && <Row label={isAr ? 'الباقة' : 'Plan'} value={order.product_variant_name} />}
        {order.account_type && <Row label={isAr ? 'تجهيز الحساب' : 'Account setup'} value={translateAccountType(order.account_type, locale)} />}
        <Row label={isAr ? 'الكمية' : 'Quantity'} value={String(order.quantity)} tabular />
        <Row label={isAr ? 'الإجمالي' : 'Total'} value={formatEGP(order.total_egp, locale)} tabular />
        <Row label={isAr ? 'طريقة الدفع' : 'Payment method'} value={order.payment_method ?? '—'} />
        <Row label={isAr ? 'تاريخ الطلب' : 'Placed'} value={formatDate(order.created_at, locale)} tabular />
      </dl>

      {showFulfillment && (
        <div className="card mt-8 p-5">
          <p className="font-semibold text-ink">{isAr ? 'بيانات الاشتراك الخاصة بيك' : 'Your access details'}</p>
          {fulfillment?.method && (
            <p className="mt-1 text-xs font-medium text-ink-muted">
              {translateFulfillmentMethod(fulfillment.method as FulfillmentMethod, locale)}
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
          <p className="font-semibold text-ink">{isAr ? 'سجل حالة الطلب' : 'Order history'}</p>
          <ul className="mt-4 space-y-5 border-s border-line ps-5">
            {history.map((entry, i) => (
              <li key={i} className="relative text-sm">
                <span className="absolute -start-[24.5px] top-1.5 h-2 w-2 rounded-full bg-accent" />
                <StatusBadge status={entry.status} locale={locale} />
                <p className="mt-1.5 text-xs text-ink-muted tabular">{formatDate(entry.created_at, locale)}</p>
                {entry.note && <p className="mt-1 text-xs text-ink-soft">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-10 text-sm text-ink-soft">
        {isAr ? 'عندك سؤال بخصوص الطلب ده؟ ' : 'Questions about this order? '}
        <Link href="/support" className="font-semibold text-accent hover:underline">
          {isAr ? 'كلّم الدعم' : 'Contact support'}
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
