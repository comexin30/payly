import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PaymentConfirmForm } from '@/components/PaymentConfirmForm';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatEGP } from '@/lib/format';
import { isSafeHttpsUrl } from '@/lib/url';
import { getServerLocale } from '@/lib/i18n/server';
import { translateOrderStatus } from '@/lib/i18n/messages';
import type { OrderStatus } from '@/lib/types';

export const metadata = { title: 'Confirm your payment', robots: { index: false, follow: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ConfirmPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ orderNumber }, query, locale] = await Promise.all([params, searchParams, getServerLocale()]);
  const isAr = locale === 'ar';
  const supabase = createAdminClient();

  let dbQuery = supabase
    .from('orders')
    .select('order_number, guest_token, status, total_egp, payment_method, payment_recipient, payment_link')
    .eq('order_number', orderNumber);

  if (query.token && UUID_RE.test(query.token)) dbQuery = dbQuery.eq('guest_token', query.token);
  else notFound();

  const { data: order } = await dbQuery.maybeSingle();
  if (!order?.guest_token) notFound();

  const method = order.payment_method as 'instapay' | 'telda';
  const recipient = String(order.payment_recipient ?? '').trim();
  const paymentAvailable = Boolean(recipient);
  const rawPaymentLink = String(order.payment_link ?? '').trim();
  const paymentLink = rawPaymentLink && isSafeHttpsUrl(rawPaymentLink) ? rawPaymentLink : null;
  const isPayable = order.status === 'pending_payment';

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mb-6 flex items-center gap-2.5 text-xs font-medium text-ink-soft animate-rise">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-accent/40 bg-accent-pale text-[11px] font-semibold text-accent-bright">✓</span>
        <span className="hidden font-semibold text-ink sm:inline">{isAr ? 'البيانات' : 'Details'}</span>
        <span className="h-px w-8 bg-accent/50" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-on-accent tabular">2</span>
        <span className="hidden font-semibold text-ink sm:inline">{isAr ? 'التحويل' : 'Payment'}</span>
        <span className="h-px w-8 bg-line" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-recessed text-[11px] font-semibold text-ink-muted tabular">3</span>
        <span className="hidden sm:inline">{isAr ? 'المراجعة' : 'Verification'}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
        <aside className="card animate-rise-delay-1 overflow-hidden p-0">
          <div className="border-b border-accent/20 bg-obsidian p-6 text-ink">
            <p className="text-xs font-medium text-accent">{isAr ? 'تحويل يدوي' : 'Manual transfer'}</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'أكّد التحويل' : 'Complete your payment'}
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-soft">
              {isAr
                ? 'حوّل المبلغ بالظبط بالجنيه، وبعدين ابعت رقم المرجع عشان نراجعه.'
                : 'Send the exact EGP amount, then submit the transfer reference for manual verification.'}
            </p>
          </div>
          <div className="p-6 text-sm text-ink-soft">
            <p>
              {isAr ? 'رقم الطلب ' : 'Order '}
              <strong className="font-semibold text-ink tabular">{orderNumber}</strong>
            </p>
            <p className="mt-4 text-xs font-medium text-ink-muted">
              {isAr ? 'حوّل المبلغ ده بالظبط' : 'Send exact amount'}
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-ink tabular">
              {formatEGP(Number(order.total_egp), locale)}
            </p>
            <p className="mt-4 text-xs font-medium text-ink-muted">
              {isAr
                ? `عن طريق ${method === 'instapay' ? 'InstaPay' : 'Telda'} إلى`
                : `Via ${method === 'instapay' ? 'InstaPay' : 'Telda'} to`}
            </p>
            <div className="mt-1.5 break-all rounded-lg border border-accent/25 bg-accent-pale/60 p-3 font-semibold text-accent-ink">
              {recipient || (isAr ? 'غير متوفر حالياً' : 'Not configured')}
            </div>
            {method === 'instapay' && paymentLink && paymentAvailable && (
              <a href={paymentLink} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-3 w-full py-2 text-xs">
                {isAr ? 'افتح InstaPay' : 'Open InstaPay'}
              </a>
            )}
            <div className="mt-5 space-y-2.5 border-t border-line pt-5 text-xs">
              <p className="flex gap-2.5">
                <span className="font-semibold text-accent">✓</span>
                <span>
                  {isAr
                    ? 'Payly مش بيسحب من أي كارت ومش بيأكد التحويل أوتوماتيك.'
                    : 'Payly never charges cards or confirms payments automatically.'}
                </span>
              </p>
              <p className="flex gap-2.5">
                <span className="font-semibold text-accent">✓</span>
                <span>
                  {isAr
                    ? 'كل تحويل InstaPay أو Telda بيتراجع يدوياً من فريقنا.'
                    : 'Every InstaPay or Telda transfer is reviewed by a person.'}
                </span>
              </p>
            </div>
          </div>
        </aside>

        {isPayable ? (
          <PaymentConfirmForm orderNumber={orderNumber} trackingToken={order.guest_token} amountEgp={Number(order.total_egp)} paymentAvailable={paymentAvailable} />
        ) : (
          <div className="card p-7 text-center">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {isAr
                ? `الطلب ده حالته دلوقتي: ${translateOrderStatus(order.status as OrderStatus, 'ar')}`
                : `This order is already ${String(order.status).replace(/_/g, ' ')}.`}
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              {isAr
                ? 'إرسال إثبات دفع جديد متاح بس لو الطلب لسه في انتظار الدفع.'
                : 'A new payment submission is only available while the order is waiting for payment.'}
            </p>
            <Link href={`/orders/track/${order.guest_token}`} className="btn-primary mt-5">
              {isAr ? 'شوف حالة الطلب' : 'View order status'}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
