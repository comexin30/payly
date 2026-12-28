'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/LocaleProvider';

interface Profile { id: string; full_name: string; email: string; whatsapp: string; referral_code: string; }

export function AccountSettingsForm() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [profile, setProfile] = useState<Profile | null>(null);
  const [referrals, setReferrals] = useState({ qualified: 0, pending: 0 });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setLoading(true);
      setLoadError(null);
      try {
        const response = await fetch('/api/account/profile', { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.profile) {
          throw new Error(data.error ?? (isAr ? 'مقدرناش نحمّل بيانات حسابك.' : 'Could not load your account profile.'));
        }
        if (cancelled) return;
        setProfile(data.profile);
        setEmail(data.profile.email);
        setReferrals(data.referrals ?? { qualified: 0, pending: 0 });
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : isAr ? 'مقدرناش نحمّل بيانات حسابك.' : 'Could not load your account profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadProfile();
    return () => { cancelled = true; };
  }, [loadAttempt, isAr]);

  if (loading) return <p className="text-sm text-ink-soft">{isAr ? 'جاري تحميل الحساب…' : 'Loading profile…'}</p>;
  if (!profile) {
    return (
      <div className="card p-6">
        <h1 className="font-display text-xl font-semibold text-ink">{isAr ? 'إعدادات الحساب' : 'Account settings'}</h1>
        <p role="alert" className="mt-3 text-sm text-danger">
          {loadError ?? (isAr ? 'مقدرناش نحمّل بيانات حسابك.' : 'Could not load your account profile.')}
        </p>
        <button type="button" onClick={() => setLoadAttempt((value) => value + 1)} className="btn-secondary mt-4">
          {isAr ? 'جرب تاني' : 'Try again'}
        </button>
      </div>
    );
  }

  const currentProfile = profile;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const cleanName = currentProfile.full_name.trim();
    const cleanWhatsapp = currentProfile.whatsapp.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) { setError(isAr ? 'الاسم لازم يكون حرفين على الأقل.' : 'Full name must contain at least 2 characters.'); return; }
    if (cleanWhatsapp && !/^\d{6,15}$/.test(cleanWhatsapp)) { setError(isAr ? 'رقم الواتساب لازم يكون 6 إلى 15 رقم بس.' : 'WhatsApp must contain 6–15 digits only.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { setError(isAr ? 'اكتب إيميل صحيح.' : 'Enter a valid email address.'); return; }
    if (password && password.length < 8) { setError(isAr ? 'كلمة السر الجديدة لازم تكون 8 حروف على الأقل.' : 'New password must be at least 8 characters.'); return; }

    setSaving(true);
    const supabase = createClient();

    const authUpdates: { email?: string; password?: string } = {};
    if (cleanEmail.toLowerCase() !== currentProfile.email.toLowerCase()) authUpdates.email = cleanEmail;
    if (password) authUpdates.password = password;
    if (Object.keys(authUpdates).length > 0) {
      const { error: authError } = await supabase.auth.updateUser(authUpdates);
      if (authError) { setSaving(false); setError(authError.message); return; }
    }

    const res = await fetch('/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: cleanName, whatsapp: cleanWhatsapp }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setSaving(false); setError(data.error ?? (isAr ? 'مقدرناش نحفظ التغييرات.' : 'Could not save your profile.')); return; }

    setProfile((current) => current ? { ...current, full_name: cleanName, whatsapp: cleanWhatsapp } : current);
    if (password) setPassword('');
    setSaving(false);
    setMessage(
      cleanEmail.toLowerCase() !== currentProfile.email.toLowerCase()
        ? isAr
          ? 'تم الحفظ. راجع إيميلك لتأكيد تغيير العنوان.'
          : 'Profile saved. Check your inbox if Supabase asks you to confirm the email change.'
        : password
        ? isAr ? 'تم تحديث الحساب وكلمة السر.' : 'Profile and password updated.'
        : isAr ? 'تم حفظ البيانات.' : 'Profile saved.'
    );
  }

  async function copyReferral() {
    await navigator.clipboard.writeText(currentProfile.referral_code);
    setMessage(isAr ? 'تم نسخ كود الإحالة.' : 'Referral code copied.');
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
      <form onSubmit={saveProfile} className="card p-6">
        <h1 className="font-display text-xl font-semibold text-ink">{isAr ? 'إعدادات الحساب' : 'Account settings'}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {isAr ? 'حدّث بيانات التواصل وتفاصيل الدخول.' : 'Update your contact information and sign-in details.'}
        </p>
        <label className="mt-5 block text-sm text-ink-soft">{isAr ? 'الاسم الكامل' : 'Full name'}<input required value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className="input mt-1.5" /></label>
        <label className="mt-4 block text-sm text-ink-soft">{isAr ? 'رقم الواتساب ' : 'WhatsApp number '}<span className="text-xs">{isAr ? '(اختياري)' : '(optional)'}</span><input inputMode="numeric" pattern="[0-9]*" maxLength={15} value={profile.whatsapp} onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value.replace(/\D/g, '').slice(0, 15) })} className="input mt-1.5" /></label>
        <label className="mt-4 block text-sm text-ink-soft">{isAr ? 'الإيميل' : 'Email'}<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1.5" /></label>
        <label className="mt-4 block text-sm text-ink-soft">{isAr ? 'كلمة سر جديدة ' : 'New password '}<span className="text-xs">{isAr ? '(سيبها فاضية لو مش هتغيرها)' : '(leave blank to keep it)'}</span><input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="input mt-1.5" autoComplete="new-password" /></label>
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {message && <p className="mt-4 text-sm text-emerald">{message}</p>}
        <button disabled={saving} className="btn-primary mt-5">{saving ? (isAr ? 'جاري الحفظ…' : 'Saving…') : (isAr ? 'حفظ التغييرات' : 'Save changes')}</button>
      </form>

      <aside className="card h-fit p-6">
        <p className="text-sm font-semibold text-ink">{isAr ? 'كود الإحالة بتاعك' : 'Your referral code'}</p>
        <p className="mt-2 text-xs leading-5 text-ink-soft">
          {isAr
            ? 'شارك الكود ده مع أصحابك. Payly بيتتبع الإحالات الناجحة بس ومش بيعمل محفظة كاش أو رصيد تلقائي.'
            : 'Share this code with friends. Payly tracks successful referrals only; it does not create a cash wallet or automatic balance.'}
        </p>
        <div className="mt-4 rounded-lg border border-accent/25 bg-accent-pale p-4 text-center font-mono text-lg font-bold tracking-wider text-accent-bright" dir="ltr">
          {currentProfile.referral_code}
        </div>
        <button type="button" onClick={copyReferral} className="btn-secondary mt-3 w-full py-2">
          {isAr ? 'نسخ الكود' : 'Copy code'}
        </button>
        <div className="mt-5 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg border border-line p-3"><p className="text-lg font-bold text-ink tabular">{referrals.qualified}</p><p className="text-[11px] text-ink-soft">{isAr ? 'مكتملة' : 'Qualified'}</p></div>
          <div className="rounded-lg border border-line p-3"><p className="text-lg font-bold text-ink tabular">{referrals.pending}</p><p className="text-[11px] text-ink-soft">{isAr ? 'قيد الانتظار' : 'Pending'}</p></div>
        </div>
      </aside>
    </div>
  );
}
