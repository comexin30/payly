'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function SupportReplyForm({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setError(null);

    const res = await fetch(`/api/support/${ticketId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? 'Could not send your reply. Please try again.');
      setSubmitting(false);
      return;
    }

    setMessage('');
    setSubmitting(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
      <label htmlFor={`reply-${ticketId}`} className="sr-only">
        Reply to this ticket
      </label>
      <textarea
        id={`reply-${ticketId}`}
        rows={2}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Write a reply…"
        className="input flex-1"
      />
      <button
        type="submit"
        disabled={submitting || !message.trim()}
        className="rounded bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-emerald-dark disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Reply'}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-600 sm:basis-full">
          {error}
        </p>
      )}
    </form>
  );
}
