'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';

function SignupPageInner() {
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
      setError('WhatsApp must contain 6–15 digits, or be left blank.');
      setSubmitting(false);
      return;
    }

    // full_name/whatsapp travel as auth user metadata; a database trigger
    // (handle_new_customer_user) creates the customers row from them, so
    // the profile exists immediately even if email confirmation is
    // required before a session is issued.
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim(), whatsapp: cleanWhatsapp },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeRedirectPath(searchParams.get('next'), '/account/dashboard'))}`,
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setSubmitting(false);
      return;
    }

    if (!data.session) {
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
        <div className="max-w-sm">
          <h1 className="font-display text-2xl italic text-ink">Check your email</h1>
          <p className="mt-3 text-sm text-ink-soft">
            We sent a confirmation link to {email}. Confirm your address, then sign in below.
          </p>
          <Link href="/account/login" className="mt-6 inline-block text-sm text-emerald-dark hover:underline">
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-150px)] items-center justify-center py-8">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-7 shadow-soft sm:p-10">
      <form onSubmit={handleSubmit}>
        <div className="border-b border-line pb-3 text-center text-sm font-semibold text-purple">Create an account</div>
        <h1 className="mt-7 text-2xl font-extrabold tracking-tight text-ink">Create your account</h1>
        <p className="mt-2 text-sm text-ink-soft">Track orders and see payment status in one place.</p>

        <label className="mt-6 block text-sm text-ink-soft">
          Full name
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="input mt-1"
          />
        </label>
        <label className="mt-4 block text-sm text-ink-soft">
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input mt-1"
          />
        </label>
        <label className="mt-4 block text-sm text-ink-soft">
          WhatsApp number <span className="text-xs font-normal text-ink-soft">(optional)</span>
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{6,15}"
            maxLength={15}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 15))}
            className="input mt-1"
            placeholder="01012345678"
          />
        </label>
        <label className="mt-4 block text-sm text-ink-soft">
          Password
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input mt-1"
          />
        </label>

        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary mt-6 w-full disabled:opacity-60"
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </button>

        <p className="mt-4 text-center text-xs text-ink-soft">
          Already have an account?{' '}
          <Link href="/account/login" className="font-semibold text-purple hover:underline">
            Sign in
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
