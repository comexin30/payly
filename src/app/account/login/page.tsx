'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { getSignupRedirectUrl } from '@/lib/authRedirect';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

function CustomerLoginPageInner() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const callbackError = searchParams.get('error');
  const nextPath = safeRedirectPath(searchParams.get('next'), '/account/dashboard');

  const callbackMessage =
    callbackError === 'expired_link'
      ? isAr
        ? 'رابط الدخول أو التأكيد ده انتهت صلاحيته. اطلب واحد جديد أو سجّل دخول تاني.'
        : 'That sign-in or confirmation link expired. Please request a new one or sign in again.'
      : callbackError === 'invalid_link'
      ? isAr
        ? 'رابط الدخول ده غير صالح.'
        : 'That sign-in link is invalid.'
      : callbackError === 'unverified'
      ? isAr
        ? 'لازم تأكد إيميلك الأول قبل ما تدخل على حسابك. لو مش لاقي الإيميل في صندوق الوارد، راجع مجلد الـ Spam.'
        : "Please verify your email address before accessing your account. If you can't find the email in your inbox, please check your spam/junk folder."
      : null;

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      if (data.user?.email_confirmed_at) {
        window.location.assign(nextPath);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, nextPath]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResendMessage(null);
    setShowResend(false);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInError) {
        if (/email not confirmed/i.test(signInError.message)) {
          setShowResend(true);
          setError(
            isAr
              ? 'لازم تأكد إيميلك الأول من رابط التفعيل اللي بعتناهولك. لو مش لاقي الإيميل في صندوق الوارد، راجع مجلد الـ Spam.'
              : "Please confirm your email address using the link we sent. If you can't find it in your inbox, please check your spam/junk folder."
          );
        } else {
          setError(isAr ? 'الإيميل أو الباسورد غلط.' : 'Invalid email or password.');
        }
        return;
      }

      const isConfirmed = Boolean(
        data.user?.email_confirmed_at ||
        (data.user as { confirmed_at?: string | null } | null)?.confirmed_at
      );

      if (!isConfirmed) {
        await supabase.auth.signOut();
        setShowResend(true);
        setError(
          isAr
            ? 'لازم تأكد إيميلك الأول قبل ما تسجّل دخول. اضغط على إعادة إرسال رابط التأكيد — ولو مش لاقي الإيميل في صندوق الوارد، راجع مجلد الـ Spam.'
            : "Please verify your email address before signing in. Use the button below to resend the confirmation email, and check your spam/junk folder if you can't find it in your inbox."
        );
        return;
      }

      window.location.assign(nextPath);
    } catch (err) {
      console.error('login threw', err);
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'حصل خطأ أثناء تسجيل الدخول، جرب تاني.'
          : 'Could not sign in. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError(isAr ? 'اكتب إيميلك الأول.' : 'Enter your email address first.');
      return;
    }
    setResending(true);
    setResendMessage(null);
    setError(null);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: { emailRedirectTo: getSignupRedirectUrl(nextPath) },
      });
      if (resendErr) {
        console.error('login resend failed', resendErr.message);
        setError(resendErr.message);
        return;
      }
      setResendMessage(
        isAr
          ? 'تم إرسال رابط تأكيد جديد. لو مش لاقيه في صندوق الوارد، راجع مجلد الـ Spam.'
          : "Confirmation email resent! If you can't find it in your inbox, please check your spam/junk folder."
      );
    } catch (err) {
      console.error('login resend threw', err);
      setError(err instanceof Error ? err.message : 'Could not resend confirmation email.');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-150px)] items-center justify-center py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-soft lg:grid-cols-[0.92fr_1.08fr]">
        <div className="hidden flex-col justify-between border-e border-accent/20 bg-obsidian p-10 text-ink lg:flex">
          <div>
            <PaylyWordmark variant="gold" className="h-7 w-auto" />
            <h2 className="mt-16 font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink">
              {isAr ? 'نوّرتنا تاني.' : 'Welcome back.'}
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              {isAr
                ? 'سجّل دخول عشان تتابع طلباتك وتشوف بيانات التسليم وتكلم الدعم.'
                : 'Sign in to manage orders, review delivery details, and reach support.'}
            </p>
          </div>
          <ul className="space-y-3 border-t border-line pt-6 text-sm text-ink-soft">
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'تابع حالة كل طلب' : 'Track every order status'}</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'شوف تفاصيل تسليم طلباتك' : 'View order delivery details'}</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'تواصل مع الدعم بخصوص أي طلب' : 'Contact support about an order'}</li>
          </ul>
        </div>

        <form onSubmit={handleSubmit} className="p-7 sm:p-10">
          <div className="mb-6 lg:hidden">
            <PaylyWordmark variant="gold" className="h-6 w-auto" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
            {isAr ? 'تسجيل الدخول' : 'Sign in'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            {isAr ? 'شوف طلباتك وحالة المراجعة.' : 'View your orders and payment status.'}
          </p>

          <label className="mt-6 block text-sm font-medium text-ink">
            {isAr ? 'الإيميل' : 'Email'}
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1.5 font-normal" />
          </label>
          <label className="mt-4 block text-sm font-medium text-ink">
            {isAr ? 'كلمة السر' : 'Password'}
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input mt-1.5 font-normal" />
          </label>
          <div className="mt-2.5 text-end">
            <Link href="/account/forgot-password" className="text-xs font-medium text-accent hover:underline">
              {isAr ? 'نسيت كلمة السر؟' : 'Forgot password?'}
            </Link>
          </div>

          {(error || callbackMessage) && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-sm text-danger">
              {error || callbackMessage}
            </p>
          )}

          {resendMessage && (
            <p role="status" className="mt-3 rounded-lg border border-accent/35 bg-accent-pale px-3 py-2 text-xs text-accent-bright">
              {resendMessage}
            </p>
          )}

          {(showResend || callbackError === 'unverified') && (
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="btn-secondary mt-3 w-full py-2 text-xs disabled:opacity-60"
            >
              {resending
                ? isAr ? 'جاري الإرسال…' : 'Sending…'
                : isAr ? 'إعادة إرسال رابط التأكيد' : 'Resend confirmation email'}
            </button>
          )}

          <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-2.5 disabled:opacity-60">
            {submitting ? (isAr ? 'جاري الدخول…' : 'Signing in…') : (isAr ? 'دخول' : 'Sign in')}
          </button>

          <p className="mt-5 text-center text-xs text-ink-soft">
            {isAr ? 'معندكش حساب؟ ' : 'No account yet? '}
            <Link href="/account/signup" className="font-semibold text-accent hover:underline">
              {isAr ? 'اعمل حساب' : 'Create one'}
            </Link>
          </p>
          <p className="mt-2 text-center text-xs text-ink-soft">
            {isAr ? 'تقدر كمان ' : 'You can also '}
            <Link href="/orders" className="font-semibold text-accent hover:underline">
              {isAr ? 'تتبع طلبك كزائر' : 'track an order as a guest'}
            </Link>
            .
          </p>
        </form>
      </div>
    </div>
  );
}

export default function CustomerLoginPage() {
  return (
    <Suspense fallback={null}>
      <CustomerLoginPageInner />
    </Suspense>
  );
}
