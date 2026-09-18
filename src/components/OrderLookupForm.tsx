'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function OrderLookupForm() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_number: orderNumber.trim(), email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tracking_token) throw new Error(data.error ?? 'Could not find that order.');
      router.replace(`/orders/track/${encodeURIComponent(data.tracking_token)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find that order.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="premium-panel mx-auto mt-8 max-w-md animate-rise p-6 text-left">
      <label className="block text-sm text-ink-soft">
        Order number
        <input required value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="PAY-20260913-0001" className="input mt-1" />
      </label>
      <label className="mt-4 block text-sm text-ink-soft">
        Email used at checkout
        <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1" />
      </label>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary mt-6 w-full disabled:opacity-60">
        {loading ? 'Looking up…' : 'Track order'}
      </button>
    </form>
  );
}
