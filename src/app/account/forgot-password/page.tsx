'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { getPasswordResetRedirectUrl } from '@/lib/authRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

export default function ForgotPasswordPage() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const supabase = createClient();
      const redirectTo = getPasswordResetRedirectUrl();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
      if (resetError) {
        console.error('password reset email failed', resetError.message);
        setError(resetError.message || (isAr ? 'مقدرناش نبعت إيميل الاستعادة، جرب تاني.' : 'Could not send the reset email. Please try again.'));
        return;
      }
      setSent(true);
    } catch (err) {
      console.error('password reset threw', err);
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'مقدرناش نبعت إيميل الاستعادة، جرب تاني.'
          : 'Could not send the reset email. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-10">
      <div className="card w-full max-w-md p-7 sm:p-9">
        <div className="mb-5">
          <PaylyWordmark variant="gold" className="h-6 w-auto" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
          {isAr ? 'استعادة كلمة السر' : 'Reset your password'}
        </h1>
        {sent ? (
          <div className="mt-4">
            <p className="text-sm leading-6 text-ink-soft">
              {isAr ? (
                <>لو في حساب مسجل بـ <strong className="text-ink">{email}</strong>، بعتنالك رابط استعادة كلمة السر. لو مش لاقيه في صندوق الوارد، راجع مجلد الـ Spam.</>
              ) : (
                <>If an account exists for <strong className="text-ink">{email}</strong>, a password-reset link has been sent. If you can&apos;t find it in your inbox, please check your spam/junk folder.</>
              )}
            </p>
            <Link href="/account/login" className="btn-secondary mt-6 w-full">
              {isAr ? 'رجوع لتسجيل الدخول' : 'Back to sign in'}
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <label className="block text-sm font-medium text-ink">
              {isAr ? 'الإيميل' : 'Email'}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1.5 font-normal" />
            </label>
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <button disabled={submitting} className="btn-primary mt-5 w-full">
              {submitting ? (isAr ? 'جاري الإرسال…' : 'Sending…') : (isAr ? 'ابعت رابط الاستعادة' : 'Send reset link')}
            </button>
            <Link href="/account/login" className="mt-4 block text-center text-xs font-medium text-accent hover:underline">
              {isAr ? 'رجوع لتسجيل الدخول' : 'Back to sign in'}
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
