import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PaymentConfirmForm } from '@/components/PaymentConfirmForm';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatEGP } from '@/lib/format';
import { isSafeHttpsUrl } from '@/lib/url';

export const metadata = { title: 'Confirm your payment', robots: { index: false, follow: false } };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ConfirmPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { orderNumber } = await params;
  const query = await searchParams;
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
      <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold text-ink-soft animate-rise">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald text-white shadow-sm">✓</span>
        <span className="hidden text-emerald-dark sm:inline">Details</span>
        <span className="h-px w-8 bg-emerald/30" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple text-white shadow-sm">2</span>
        <span className="hidden text-purple sm:inline">Payment</span>
        <span className="h-px w-8 bg-line" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white">3</span>
        <span className="hidden sm:inline">Verification</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[.82fr_1.18fr] lg:items-start">
        <aside className="premium-panel animate-rise-delay-1 overflow-hidden p-0">
          <div className="bg-gradient-to-br from-[#321576] via-[#5124c8] to-[#7650e8] p-6 text-white">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">Manual payment</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Complete your payment</h1>
            <p className="mt-3 text-sm leading-6 text-white/75">Send the exact EGP amount, then submit the transfer reference for manual verification.</p>
          </div>
          <div className="p-6 text-sm text-ink-soft">
            <p>Order <strong className="text-ink">{orderNumber}</strong></p>
            <p className="mt-4 text-xs font-bold uppercase tracking-wide text-ink-soft">Send exactly</p>
            <p className="mt-1 text-2xl font-extrabold text-ink">{formatEGP(Number(order.total_egp))}</p>
            <p className="mt-4 text-xs font-bold uppercase tracking-wide text-ink-soft">Via {method === 'instapay' ? 'InstaPay' : 'Telda'} to</p>
            <div className="mt-2 rounded-xl border border-purple/15 bg-purple-pale/45 p-3 font-bold text-ink">{recipient || 'Not configured'}</div>
            {method === 'instapay' && paymentLink && paymentAvailable && (
              <a href={paymentLink} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-3 w-full py-2">Open InstaPay ↗</a>
            )}
            <div className="mt-5 space-y-3">
              <p className="flex gap-3"><span className="font-bold text-purple">✓</span><span>Payly does not automatically charge or verify a payment.</span></p>
              <p className="flex gap-3"><span className="font-bold text-purple">✓</span><span>Every InstaPay/Telda submission is reviewed by an admin.</span></p>
            </div>
          </div>
        </aside>

        {isPayable ? (
          <PaymentConfirmForm orderNumber={orderNumber} trackingToken={order.guest_token} amountEgp={Number(order.total_egp)} paymentAvailable={paymentAvailable} />
        ) : (
          <div className="premium-panel p-6 text-center">
            <h2 className="text-xl font-extrabold">This order is already {String(order.status).replace(/_/g, ' ')}.</h2>
            <p className="mt-2 text-sm text-ink-soft">A new payment submission is only available while the order is waiting for payment.</p>
            <Link href={`/orders/track/${order.guest_token}`} className="btn-primary mt-5">View order status</Link>
          </div>
        )}
      </div>
    </div>
  );
}
