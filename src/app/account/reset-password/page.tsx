'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

type RecoveryState = 'checking' | 'ready' | 'invalid';

export default function ResetPasswordPage() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const [state, setState] = useState<RecoveryState>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setState('ready');
      }
    });

    (async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type');

        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          window.history.replaceState({}, '', window.location.pathname);
          if (!cancelled) {
            setState(exchangeErr ? 'invalid' : 'ready');
          }
          return;
        }

        if (tokenHash && type === 'recovery') {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          window.history.replaceState({}, '', window.location.pathname);
          if (!cancelled) {
            setState(otpErr ? 'invalid' : 'ready');
          }
          return;
        }

        const hash = window.location.hash.replace(/^#/, '');
        if (hash) {
          const hashParams = new URLSearchParams(hash);
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');
          if (accessToken && refreshToken) {
            const { error: sessionErr } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            window.history.replaceState({}, '', window.location.pathname);
            if (!cancelled) {
              setState(sessionErr ? 'invalid' : 'ready');
            }
            return;
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!cancelled) {
          setState(session ? 'ready' : 'invalid');
        }
      } catch {
        if (!cancelled) setState('invalid');
      }
    })();

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      return setError(isAr ? 'استخدم 8 حروف على الأقل.' : 'Use at least 8 characters.');
    }
    if (password !== confirm) {
      return setError(isAr ? 'كلمتين السر مش متطابقين.' : 'Passwords do not match.');
    }
    setSubmitting(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      setState('invalid');
      return setError(
        isAr
          ? 'رابط الاستعادة ده غير صالح أو انتهت صلاحيته. اطلب رابط جديد.'
          : 'This reset link is invalid or expired. Request a new one.'
      );
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) return setError(updateError.message);
    setSuccess(true);
    window.setTimeout(() => {
      router.push('/account/dashboard?password=updated');
      router.refresh();
    }, 900);
  }

  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-10">
      <div className="card w-full max-w-md p-7 sm:p-9">
        <div className="mb-5">
          <PaylyWordmark variant="gold" className="h-6 w-auto" />
        </div>

        {state === 'checking' && (
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'جاري التحقق من رابط الاستعادة…' : 'Verifying reset link…'}
            </h1>
            <p className="mt-2 text-sm text-ink-soft">
              {isAr ? 'ثواني وهنفتحلك صفحة تغيير كلمة السر.' : 'Just a moment while we validate your recovery session.'}
            </p>
          </div>
        )}

        {state === 'invalid' && (
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'الرابط غير صالح أو انتهت صلاحيته' : 'Reset link expired or invalid'}
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-soft">
              {isAr
                ? 'اطلب رابط استعادة جديد وهنبعتهولك على إيميلك فوراً.'
                : 'Request a fresh password reset link and we will send it to your inbox.'}
            </p>
            <Link href="/account/forgot-password" className="btn-primary mt-6 w-full">
              {isAr ? 'اطلب رابط استعادة جديد' : 'Request a new reset link'}
            </Link>
          </div>
        )}

        {state === 'ready' && success && (
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'تم تحديث كلمة السر!' : 'Password updated!'}
            </h1>
            <p className="mt-2 text-sm text-ink-soft">
              {isAr ? 'جاري تحويلك لحسابك…' : 'Redirecting you to your account…'}
            </p>
          </div>
        )}

        {state === 'ready' && !success && (
          <form onSubmit={submit}>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'اختار كلمة سر جديدة' : 'Choose a new password'}
            </h1>
            <label className="mt-5 block text-sm font-medium text-ink">
              {isAr ? 'كلمة السر الجديدة' : 'New password'}
              <input
                required
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input mt-1.5 font-normal"
                autoComplete="new-password"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-ink">
              {isAr ? 'تأكيد كلمة السر' : 'Confirm password'}
              <input
                required
                minLength={8}
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="input mt-1.5 font-normal"
                autoComplete="new-password"
              />
            </label>
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <button disabled={submitting} className="btn-primary mt-5 w-full">
              {submitting ? (isAr ? 'جاري التحديث…' : 'Updating…') : (isAr ? 'تحديث كلمة السر' : 'Update password')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
