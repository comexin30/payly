'use client';

import { useState } from 'react';

export function SupportForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, order_number: orderNumber, message }),
    });
    const data = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      setError(data.error ?? 'Could not submit your message.');
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mt-8 card p-6 text-sm text-ink-soft">
        Thanks — we received your message and will get back to you by email.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 max-w-lg space-y-4 card p-6">
      <label className="block text-sm text-ink-soft">
        Name
        <input required value={name} onChange={(e) => setName(e.target.value)} className="input mt-1" />
      </label>
      <label className="block text-sm text-ink-soft">
        Email
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input mt-1"
        />
      </label>
      <label className="block text-sm text-ink-soft">
        Order number (optional)
        <input
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="PAY-20260913-0001"
          className="input mt-1"
        />
      </label>
      <label className="block text-sm text-ink-soft">
        How can we help?
        <textarea
          required
          minLength={10}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="input mt-1"
        />
      </label>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
