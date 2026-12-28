'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { getSignupRedirectUrl } from '@/lib/authRedirect';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

function SignupPageInner() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const cleanWhatsapp = whatsapp.replace(/\D/g, '');
    if (cleanWhatsapp && !/^\d{6,15}$/.test(cleanWhatsapp)) {
      setError(isAr ? 'رقم الواتساب لازم يكون 6 إلى 15 رقم أو سيبه فاضي.' : 'WhatsApp must contain 6–15 digits, or be left blank.');
      setSubmitting(false);
      return;
    }

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim(), whatsapp: cleanWhatsapp },
        emailRedirectTo: getSignupRedirectUrl(safeRedirectPath(searchParams.get('next'), '/account/dashboard')),
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setSubmitting(false);
      return;
    }

    const isConfirmed = Boolean(
      data.user?.email_confirmed_at ||
      (data.user as { confirmed_at?: string | null } | null)?.confirmed_at
    );

    // Never allow an unverified user to continue straight into the dashboard
    // even if Supabase returned a session before email confirmation.
    if (!data.session || !isConfirmed) {
      if (data.session) {
        await supabase.auth.signOut();
      }
      setNeedsConfirmation(true);
      setSubmitting(false);
      return;
    }

    const next = safeRedirectPath(searchParams.get('next'), '/account/dashboard');
    router.push(next);
    router.refresh();
  }

  if (needsConfirmation) {
    return (
      <div className="container-page flex min-h-[70vh] items-center justify-center py-14 text-center">
        <div className="card max-w-sm p-8">
          <h1 className="font-display text-2xl font-semibold text-ink">
            {isAr ? 'راجع إيميلك' : 'Check your email'}
          </h1>
          <p className="mt-3 text-sm leading-6 text-ink-soft">
            {isAr
              ? `بعتنالك رابط تأكيد على ${email}. أكّد إيميلك وبعدها سجّل دخول.`
              : `We sent a confirmation link to ${email}. Confirm your address, then sign in below.`}
          </p>
          <Link href="/account/login" className="btn-primary mt-6 w-full">
            {isAr ? 'روح لصفحة الدخول' : 'Go to sign in'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-150px)] items-center justify-center py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-soft lg:grid-cols-[0.88fr_1.12fr]">
        <div className="hidden flex-col justify-between border-e border-accent/20 bg-obsidian p-10 text-ink lg:flex">
          <div>
            <PaylyWordmark variant="gold" className="h-7 w-auto" />
            <h2 className="mt-16 font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink">
              {isAr ? 'مكان واحد لكل طلباتك الرقمية.' : 'One place for all your digital orders.'}
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              {isAr
                ? 'احتفظ بسجل طلباتك وبيانات التسليم وكود الإحالة الخاص بيك.'
                : 'Keep your order history, delivery details, and referral code organized.'}
            </p>
          </div>
          <ul className="space-y-3 border-t border-line pt-6 text-sm text-ink-soft">
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'أسعار بالجنيه مع مراجعة يدوية' : 'EGP pricing with manual verification'}</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'سجل محفوظ لكل طلباتك' : 'Saved order history and receipts'}</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>{isAr ? 'تقييمات موثقة بعد التسليم' : 'Verified reviews after delivery'}</li>
          </ul>
        </div>

        <form onSubmit={handleSubmit} className="p-7 sm:p-10">
          <div className="mb-6 lg:hidden">
            <PaylyWordmark variant="gold" className="h-6 w-auto" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
            {isAr ? 'اعمل حساب جديد' : 'Create your account'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            {isAr ? 'تابع طلباتك وحالة الدفع من مكان واحد.' : 'Track orders and see payment status in one place.'}
          </p>

          <label className="mt-6 block text-sm font-medium text-ink">
            {isAr ? 'الاسم الكامل' : 'Full name'}
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="input mt-1.5 font-normal" />
          </label>
          <label className="mt-4 block text-sm font-medium text-ink">
            {isAr ? 'الإيميل' : 'Email'}
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1.5 font-normal" />
          </label>
          <label className="mt-4 block text-sm font-medium text-ink">
            {isAr ? 'رقم الواتساب ' : 'WhatsApp number '}
            <span className="text-xs font-normal text-ink-muted">{isAr ? '(اختياري)' : '(optional)'}</span>
            <input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]{6,15}"
              maxLength={15}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 15))}
              className="input mt-1.5 font-normal"
              placeholder="01012345678"
            />
          </label>
          <label className="mt-4 block text-sm font-medium text-ink">
            {isAr ? 'كلمة السر' : 'Password'}
            <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input mt-1.5 font-normal" />
          </label>

          {error && <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}

          <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-2.5 disabled:opacity-60">
            {submitting ? (isAr ? 'جاري الإنشاء…' : 'Creating account…') : (isAr ? 'إنشاء الحساب' : 'Create account')}
          </button>

          <p className="mt-5 text-center text-xs text-ink-soft">
            {isAr ? 'عندك حساب فعلاً؟ ' : 'Already have an account? '}
            <Link href="/account/login" className="font-semibold text-accent hover:underline">
              {isAr ? 'سجّل دخول' : 'Sign in'}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupPageInner />
    </Suspense>
  );
}
