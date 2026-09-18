'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatEGP } from '@/lib/format';

export function PaymentConfirmForm({
  orderNumber,
  trackingToken,
  amountEgp,
  paymentAvailable = true,
}: {
  orderNumber: string;
  trackingToken: string;
  amountEgp: number;
  paymentAvailable?: boolean;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    formData.set('order_number', orderNumber);
    formData.set('guest_token', trackingToken);

    try {
      const res = await fetch('/api/payments', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="premium-panel animate-rise border-emerald/20 bg-gradient-to-br from-white to-emerald-light/35 p-6 text-center">
        <p className="text-xl font-extrabold text-ink">Your payment has been submitted for verification.</p>
        <p className="mt-2 text-sm text-ink-soft">We&apos;ll update your order after a person verifies the transfer.</p>
        <button onClick={() => router.replace(`/orders/track/${trackingToken}`)} className="btn-primary mt-5">View order status</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="premium-panel animate-rise p-6" encType="multipart/form-data">
      <div className="rounded-xl border border-purple/10 bg-purple-pale/45 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-purple/70">Amount expected</p>
        <p className="mt-1 text-2xl font-extrabold text-ink">{formatEGP(amountEgp)}</p>
        <p className="mt-1 text-xs text-ink-soft">The amount is locked to the order total and cannot be changed here.</p>
      </div>

      <label className="mt-5 block text-sm text-ink-soft">
        Transaction / reference ID
        <input name="transaction_reference" required minLength={3} maxLength={120} placeholder="e.g. the InstaPay/Telda reference number" className="input mt-1" />
      </label>

      <label className="mt-4 block text-sm text-ink-soft">
        Payment screenshot (optional)
        <input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" className="mt-1 block w-full text-sm text-ink-soft file:mr-3 file:rounded file:border-0 file:bg-paper-dim file:px-3 file:py-2 file:text-sm file:text-ink" />
      </label>

      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      {!paymentAvailable && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-danger">This order&apos;s payment method is temporarily unavailable. Contact support before sending money.</p>}

      <button type="submit" disabled={submitting || !paymentAvailable} className="btn-primary mt-6 w-full disabled:opacity-60">
        {submitting ? 'Submitting…' : 'Submit for verification'}
      </button>
    </form>
  );
}
