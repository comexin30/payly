'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

export default function ResetPasswordPage() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError(isAr ? 'استخدم 8 حروف على الأقل.' : 'Use at least 8 characters.');
    if (password !== confirm) return setError(isAr ? 'كلمتين السر مش متطابقين.' : 'Passwords do not match.');
    setSubmitting(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      setError(isAr ? 'رابط الاستعادة ده غير صالح أو انتهت صلاحيته. اطلب رابط جديد.' : 'This reset link is invalid or expired. Request a new one.');
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) return setError(updateError.message);
    router.push('/account/dashboard?password=updated');
    router.refresh();
  }

  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-10">
      <form onSubmit={submit} className="card w-full max-w-md p-7 sm:p-9">
        <div className="mb-5">
          <PaylyWordmark variant="gold" className="h-6 w-auto" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
          {isAr ? 'اختار كلمة سر جديدة' : 'Choose a new password'}
        </h1>
        <label className="mt-5 block text-sm font-medium text-ink">
          {isAr ? 'كلمة السر الجديدة' : 'New password'}
          <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input mt-1.5 font-normal" autoComplete="new-password" />
        </label>
        <label className="mt-4 block text-sm font-medium text-ink">
          {isAr ? 'تأكيد كلمة السر' : 'Confirm password'}
          <input required minLength={8} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input mt-1.5 font-normal" autoComplete="new-password" />
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <button disabled={submitting} className="btn-primary mt-5 w-full">
          {submitting ? (isAr ? 'جاري التحديث…' : 'Updating…') : (isAr ? 'تحديث كلمة السر' : 'Update password')}
        </button>
      </form>
    </div>
  );
}
