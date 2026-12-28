'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@/components/LocaleProvider';

export function SupportReplyForm({ ticketId }: { ticketId: string }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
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
      setError(data?.error ?? (isAr ? 'مقدرناش نبعت ردك، جرب تاني.' : 'Could not send your reply. Please try again.'));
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
        {isAr ? 'رد على التذكرة' : 'Reply to this ticket'}
      </label>
      <textarea
        id={`reply-${ticketId}`}
        rows={2}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={isAr ? 'اكتب ردك…' : 'Write a reply…'}
        className="input flex-1"
      />
      <button
        type="submit"
        disabled={submitting || !message.trim()}
        className="btn-primary px-4 py-2 text-sm disabled:opacity-60"
      >
        {submitting ? (isAr ? 'جاري الإرسال…' : 'Sending…') : (isAr ? 'رد' : 'Reply')}
      </button>
      {error && (
        <p role="alert" className="text-xs text-danger sm:basis-full">
          {error}
        </p>
      )}
    </form>
  );
}
