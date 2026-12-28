'use client';

import { useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';

export function ReviewForm({ orderNumber }: { orderNumber: string }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_number: orderNumber, rating, title, comment }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? (isAr ? 'مقدرناش نبعت التقييم.' : 'Could not submit review.'));
      return;
    }
    setMessage(isAr ? 'شكراً ليك — تقييمك اتبعت للمراجعة قبل النشر.' : 'Thanks — your review was submitted for approval.');
    setComment('');
    setTitle('');
  }

  return (
    <form onSubmit={submit} className="card mt-5 p-5">
      <p className="font-semibold text-ink">{isAr ? 'قيّم الاشتراك ده' : 'Review this subscription'}</p>
      <p className="mt-1 text-xs text-ink-soft">
        {isAr
          ? 'التقييم متاح بعد التسليم الفعلي وبيتراجع قبل ما يظهر للناس.'
          : 'Reviews are available only after verified fulfillment and are moderated before appearing publicly.'}
      </p>
      <label className="mt-4 block text-sm text-ink-soft">
        {isAr ? 'التقييم' : 'Rating'}
        <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="input mt-1.5">
          <option value={5}>{isAr ? '5 — ممتاز' : '5 — Excellent'}</option>
          <option value={4}>{isAr ? '4 — كويس جداً' : '4 — Good'}</option>
          <option value={3}>{isAr ? '3 — عادي' : '3 — Okay'}</option>
          <option value={2}>{isAr ? '2 — مش حلو' : '2 — Poor'}</option>
          <option value={1}>{isAr ? '1 — وحش جداً' : '1 — Very poor'}</option>
        </select>
      </label>
      <label className="mt-3 block text-sm text-ink-soft">
        {isAr ? 'عنوان قصير (اختياري)' : 'Title (optional)'}
        <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className="input mt-1.5" />
      </label>
      <label className="mt-3 block text-sm text-ink-soft">
        {isAr ? 'رأيك' : 'Review'}
        <textarea required minLength={10} maxLength={1500} rows={4} value={comment} onChange={(e) => setComment(e.target.value)} className="input mt-1.5" />
      </label>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {message && <p className="mt-3 text-sm text-emerald">{message}</p>}
      <button disabled={saving} className="btn-primary mt-4">
        {saving ? (isAr ? 'جاري الإرسال…' : 'Submitting…') : (isAr ? 'ابعت التقييم' : 'Submit review')}
      </button>
    </form>
  );
}
