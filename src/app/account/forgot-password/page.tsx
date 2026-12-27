'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { PaylyWordmark } from '@/components/PaylyWordmark';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/account/reset-password')}`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setSubmitting(false);
    if (resetError) {
      setError('Could not send the reset email. Please try again.');
      return;
    }
    setSent(true);
  }

  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-10">
      <div className="card w-full max-w-md p-7 sm:p-9">
        <div className="mb-5">
          <PaylyWordmark variant="dark" className="h-6 w-auto" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">Reset your password</h1>
        {sent ? (
          <div className="mt-4">
            <p className="text-sm leading-6 text-ink-soft">If an account exists for <strong className="text-ink">{email}</strong>, a password-reset link has been sent. Check your inbox and spam folder.</p>
            <Link href="/account/login" className="btn-secondary mt-6 w-full">Back to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <label className="block text-sm font-medium text-ink">Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1.5 font-normal" />
            </label>
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <button disabled={submitting} className="btn-primary mt-5 w-full">{submitting ? 'Sending…' : 'Send reset link'}</button>
            <Link href="/account/login" className="mt-4 block text-center text-xs font-medium text-accent hover:underline">Back to sign in</Link>
          </form>
        )}
      </div>
    </div>
  );
}
