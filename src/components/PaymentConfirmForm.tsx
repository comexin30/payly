'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatEGP } from '@/lib/format';
import { useLocale } from '@/components/LocaleProvider';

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
  const { locale } = useLocale();
  const isAr = locale === 'ar';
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
      if (!res.ok) throw new Error(data.error ?? (isAr ? 'حصل خطأ، جرب تاني.' : 'Something went wrong.'));
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'حصل خطأ، جرب تاني.' : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="card animate-rise border-accent/30 bg-accent-pale/35 p-7 text-center">
        <p className="font-display text-2xl font-semibold text-ink">
          {isAr ? 'تم إرسال إثبات التحويل للمراجعة.' : 'Payment submitted for verification.'}
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          {isAr
            ? 'هنحدّث حالة طلبك أول ما شخص من فريقنا يراجع التحويل. بعتنالك كمان تأكيد على إيميلك — لو مش لاقيه في صندوق الوارد، راجع مجلد الـ Spam.'
            : "We'll update your order once a person checks the transfer. We also sent a confirmation to your email — check your spam/junk folder if you can't find it in your inbox."}
        </p>
        <button onClick={() => router.replace(`/orders/track/${trackingToken}`)} className="btn-primary mt-5">
          {isAr ? 'تابع حالة الطلب' : 'View order status'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card animate-rise p-6 sm:p-7" encType="multipart/form-data">
      <div className="rounded-xl border border-line bg-recessed/55 p-4">
        <p className="text-xs font-medium text-ink-muted">{isAr ? 'المبلغ المطلوب' : 'Amount expected'}</p>
        <p className="mt-1 text-2xl font-bold text-ink tabular">{formatEGP(amountEgp, locale)}</p>
        <p className="mt-1 text-xs text-ink-soft">
          {isAr ? 'المبلغ مربوط بإجمالي الطلب ومينفعش يتعدل هنا.' : 'Locked to the order total and cannot be edited here.'}
        </p>
      </div>

      <label className="mt-5 block text-sm font-medium text-ink">
        {isAr ? 'رقم مرجع التحويل' : 'Transaction / reference ID'}
        <input
          name="transaction_reference"
          required
          minLength={3}
          maxLength={120}
          placeholder={isAr ? 'رقم المرجع من InstaPay أو Telda' : 'InstaPay or Telda reference number'}
          className="input mt-1.5 font-normal"
        />
      </label>

      <label className="mt-4 block text-sm font-medium text-ink">
        {isAr ? 'صورة إيصال التحويل' : 'Payment screenshot'}{' '}
        <span className="text-xs font-normal text-ink-muted">{isAr ? '(اختياري)' : '(optional)'}</span>
        <input
          name="screenshot"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="mt-1.5 block w-full text-sm font-normal text-ink-soft file:me-3 file:rounded-lg file:border file:border-line file:bg-recessed file:px-3 file:py-2 file:text-xs file:font-semibold file:text-ink hover:file:bg-line"
        />
      </label>

      {error && <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
      {!paymentAvailable && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg p-3 text-sm text-danger">
          {isAr
            ? 'طريقة الدفع دي غير متاحة مؤقتاً. كلم الدعم قبل ما تحوّل أي فلوس.'
            : "This order's payment method is temporarily unavailable. Contact support before sending money."}
        </p>
      )}

      <button type="submit" disabled={submitting || !paymentAvailable} className="btn-primary mt-6 w-full py-3 disabled:opacity-60">
        {submitting ? (isAr ? 'جاري الإرسال…' : 'Submitting…') : (isAr ? 'إرسال للمراجعة' : 'Submit for verification')}
      </button>
    </form>
  );
}
