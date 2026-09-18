'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

interface Profile { id: string; full_name: string; email: string; whatsapp: string; referral_code: string; }

export function AccountSettingsForm() {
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
          throw new Error(data.error ?? 'Could not load your account profile.');
        }
        if (cancelled) return;
        setProfile(data.profile);
        setEmail(data.profile.email);
        setReferrals(data.referrals ?? { qualified: 0, pending: 0 });
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Could not load your account profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadProfile();
    return () => { cancelled = true; };
  }, [loadAttempt]);

  if (loading) return <p className="text-sm text-ink-soft">Loading profile…</p>;
  if (!profile) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-extrabold">Account settings</h1>
        <p role="alert" className="mt-3 text-sm text-danger">
          {loadError ?? 'Could not load your account profile.'}
        </p>
        <button type="button" onClick={() => setLoadAttempt((value) => value + 1)} className="btn-secondary mt-4">
          Try again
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
    if (cleanName.length < 2) { setError('Full name must contain at least 2 characters.'); return; }
    if (cleanWhatsapp && !/^\d{6,15}$/.test(cleanWhatsapp)) { setError('WhatsApp must contain 6–15 digits only.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { setError('Enter a valid email address.'); return; }
    if (password && password.length < 8) { setError('New password must be at least 8 characters.'); return; }

    setSaving(true);
    const supabase = createClient();

    // Apply Auth changes in a single Supabase request before mutating the
    // customer profile. This avoids the old partial-save case where an email
    // change could succeed and a password change fail (or vice versa).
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
    if (!res.ok) { setSaving(false); setError(data.error ?? 'Could not save your profile.'); return; }

    setProfile((current) => current ? { ...current, full_name: cleanName, whatsapp: cleanWhatsapp } : current);
    if (password) setPassword('');
    setSaving(false);
    setMessage(cleanEmail.toLowerCase() !== currentProfile.email.toLowerCase()
      ? 'Profile saved. Check your inbox if Supabase asks you to confirm the email change.'
      : password ? 'Profile and password updated.' : 'Profile saved.');
  }

  async function copyReferral() {
    await navigator.clipboard.writeText(currentProfile.referral_code);
    setMessage('Referral code copied.');
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
      <form onSubmit={saveProfile} className="card p-6">
        <h1 className="text-xl font-extrabold">Account settings</h1>
        <p className="mt-1 text-sm text-ink-soft">Update your contact information and sign-in details.</p>
        <label className="mt-5 block text-sm text-ink-soft">Full name<input required value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className="input mt-1" /></label>
        <label className="mt-4 block text-sm text-ink-soft">WhatsApp number <span className="text-xs">(optional)</span><input inputMode="numeric" pattern="[0-9]*" maxLength={15} value={profile.whatsapp} onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value.replace(/\D/g, '').slice(0, 15) })} className="input mt-1" /></label>
        <label className="mt-4 block text-sm text-ink-soft">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input mt-1" /></label>
        <label className="mt-4 block text-sm text-ink-soft">New password <span className="text-xs">(leave blank to keep it)</span><input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="input mt-1" autoComplete="new-password" /></label>
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {message && <p className="mt-4 text-sm text-emerald-dark">{message}</p>}
        <button disabled={saving} className="btn-primary mt-5">{saving ? 'Saving…' : 'Save changes'}</button>
      </form>

      <aside className="card h-fit p-6">
        <p className="text-sm font-bold">Your referral code</p>
        <p className="mt-2 text-xs leading-5 text-ink-soft">Share this code with friends. Payly tracks successful referrals only; it does not create a cash wallet or automatic balance.</p>
        <div className="mt-4 rounded-lg bg-paper-dim p-4 text-center font-mono text-lg font-bold tracking-wider">{currentProfile.referral_code}</div>
        <button type="button" onClick={copyReferral} className="btn-secondary mt-3 w-full py-2">Copy code</button>
        <div className="mt-5 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg border border-line p-3"><p className="text-lg font-extrabold">{referrals.qualified}</p><p className="text-[10px] text-ink-soft">Qualified</p></div>
          <div className="rounded-lg border border-line p-3"><p className="text-lg font-extrabold">{referrals.pending}</p><p className="text-[10px] text-ink-soft">Pending</p></div>
        </div>
      </aside>
    </div>
  );
}
