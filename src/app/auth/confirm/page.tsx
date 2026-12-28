'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'recovery',
  'signup',
  'invite',
  'magiclink',
  'email_change',
  'email',
]);

function AuthConfirmInner() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const searchParams = useSearchParams();

  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const rawType = searchParams.get('type');
  const isRecovery = rawType === 'recovery';
  const defaultNext = isRecovery ? '/account/reset-password' : '/account/dashboard';
  const next = safeRedirectPath(searchParams.get('next'), defaultNext);

  const hasValidToken = Boolean(
    code || (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType))
  );

  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setVerifying(true);
    setError(null);
    const supabase = createClient();

    try {
      if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
        const otpType = rawType as EmailOtpType;
        let { error: verifyErr } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });

        // Newer Supabase Auth templates may emit signup confirmation hashes as type='email'.
        if (verifyErr && otpType === 'signup') {
          const retry = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'email',
          });
          verifyErr = retry.error;
        }

        if (verifyErr) {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            router.push(next);
            router.refresh();
            return;
          }
          setError(
            isAr
              ? `الرابط ده غير صالح أو انتهت صلاحيته. (${verifyErr.message})`
              : `This link is invalid or has expired. (${verifyErr.message})`
          );
          setVerifying(false);
          return;
        }

        router.push(next);
        router.refresh();
        return;
      }

      if (code) {
        const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeErr) {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            router.push(next);
            router.refresh();
            return;
          }
          setError(
            isAr
              ? `الرابط ده غير صالح أو انتهت صلاحيته. (${exchangeErr.message})`
              : `This link is invalid or has expired. (${exchangeErr.message})`
          );
          setVerifying(false);
          return;
        }

        router.push(next);
        router.refresh();
        return;
      }

      setError(isAr ? 'الرابط غير مكتمل أو غير صالح.' : 'This confirmation link is incomplete or invalid.');
      setVerifying(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'حصل خطأ أثناء التحقق من الرابط.'
          : 'Something went wrong while verifying your link.'
      );
      setVerifying(false);
    }
  }

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="card w-full max-w-md p-7 text-center sm:p-9">
        <div className="mb-6 flex justify-center">
          <PaylyWordmark variant="gold" className="h-7 w-auto" />
        </div>

        {!hasValidToken ? (
          <>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isAr ? 'الرابط غير صالح' : 'Invalid link'}
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-soft">
              {isAr
                ? 'الرابط ده ناقص أو غير صحيح. اطلب رابط جديد من صفحة الدخول أو استعادة كلمة السر.'
                : 'This link is missing required verification details. Please request a fresh link.'}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link href={isRecovery ? '/account/forgot-password' : '/account/login'} className="btn-primary w-full">
                {isRecovery
                  ? isAr ? 'اطلب رابط استعادة جديد' : 'Request a new reset link'
                  : isAr ? 'الذهاب لتسجيل الدخول' : 'Go to sign in'}
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
              {isRecovery
                ? isAr ? 'إعادة تعيين كلمة السر' : 'Reset your password'
                : isAr ? 'تأكيد بريدك الإلكتروني' : 'Confirm your email address'}
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-soft">
              {isRecovery
                ? isAr
                  ? 'اضغط على الزر تحت عشان نأكد الرابط وتختار كلمة سر جديدة.'
                  : 'Click the button below to verify your link and choose a new password.'
                : isAr
                ? 'اضغط على الزر تحت عشان تفعل حسابك على Payly.'
                : 'Click the button below to activate your Payly account.'}
            </p>

            {error && (
              <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-xs leading-5 text-danger">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleConfirm}
              disabled={verifying}
              className="btn-primary mt-6 w-full py-3 disabled:opacity-60"
            >
              {verifying
                ? isAr ? 'جاري التحقق…' : 'Verifying…'
                : isRecovery
                ? isAr ? 'كمّل لتغيير كلمة السر' : 'Continue to reset password'
                : isAr ? 'تفعيل حسابي' : 'Verify my account'}
            </button>

            {error && (
              <Link
                href={isRecovery ? '/account/forgot-password' : '/account/signup'}
                className="mt-4 block text-xs font-semibold text-accent hover:underline"
              >
                {isRecovery
                  ? isAr ? 'اطلب رابط استعادة جديد' : 'Request a new reset link'
                  : isAr ? 'رجوع لإنشاء حساب / إعادة إرسال' : 'Back to sign up'}
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthConfirmPage() {
  return (
    <Suspense fallback={null}>
      <AuthConfirmInner />
    </Suspense>
  );
}
