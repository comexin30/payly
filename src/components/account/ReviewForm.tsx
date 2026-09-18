'use client';

import { useState } from 'react';

export function ReviewForm({ orderNumber }: { orderNumber: string }) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(null); setMessage(null);
    const res = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_number: orderNumber, rating, title, comment }) });
    const data = await res.json().catch(() => ({})); setSaving(false);
    if (!res.ok) { setError(data.error ?? 'Could not submit review.'); return; }
    setMessage('Thanks — your review was submitted for approval.'); setComment(''); setTitle('');
  }

  return (
    <form onSubmit={submit} className="card mt-5 p-5">
      <p className="font-bold">Review this subscription</p>
      <p className="mt-1 text-xs text-ink-soft">Reviews are available only after verified fulfillment and are moderated before appearing publicly.</p>
      <label className="mt-4 block text-sm text-ink-soft">Rating
        <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="input mt-1">
          <option value={5}>5 — Excellent</option><option value={4}>4 — Good</option><option value={3}>3 — Okay</option><option value={2}>2 — Poor</option><option value={1}>1 — Very poor</option>
        </select>
      </label>
      <label className="mt-3 block text-sm text-ink-soft">Title (optional)<input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className="input mt-1" /></label>
      <label className="mt-3 block text-sm text-ink-soft">Review<textarea required minLength={10} maxLength={1500} rows={4} value={comment} onChange={(e) => setComment(e.target.value)} className="input mt-1" /></label>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}{message && <p className="mt-3 text-sm text-emerald-dark">{message}</p>}
      <button disabled={saving} className="btn-primary mt-4">{saving ? 'Submitting…' : 'Submit review'}</button>
    </form>
  );
}
