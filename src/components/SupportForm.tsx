'use client';

import { useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';

export function SupportForm() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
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
      setError(data.error ?? (isAr ? 'مقدرناش نبعت رسالتك، جرب تاني.' : 'Could not submit your message.'));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="card mt-8 max-w-lg p-6 text-sm text-ink-soft">
        {isAr
          ? 'شكراً ليك — رسالتك وصلتنا وهنرد عليك على الإيميل. لو مش لاقي ردّنا في صندوق الوارد، راجع مجلد الـ Spam.'
          : "Thanks — we received your message and will reply by email. If you can't find our reply in your inbox, please check your spam/junk folder."}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card mt-8 max-w-lg space-y-4 p-6">
      <label className="block text-sm font-medium text-ink">
        {isAr ? 'الاسم' : 'Name'}
        <input required value={name} onChange={(e) => setName(e.target.value)} className="input mt-1.5 font-normal" />
      </label>
      <label className="block text-sm font-medium text-ink">
        {isAr ? 'الإيميل' : 'Email'}
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input mt-1.5 font-normal"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {isAr ? 'رقم الطلب (اختياري)' : 'Order number (optional)'}
        <input
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="PAY-20260913-0001"
          className="input mt-1.5 font-normal tabular"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {isAr ? 'نقدر نساعدك إزاي؟' : 'How can we help?'}
        <textarea
          required
          minLength={10}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="input mt-1.5 font-normal"
        />
      </label>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-60">
        {submitting ? (isAr ? 'جاري الإرسال…' : 'Sending…') : (isAr ? 'ابعت الرسالة' : 'Send message')}
      </button>
    </form>
  );
}
