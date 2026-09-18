'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';

function AdminLoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError('Invalid email or password.');
      setSubmitting(false);
      return;
    }

    // Supabase Auth accepting the password only proves this is a valid
    // account. Admin access additionally requires an admin_users row. Check
    // that on the server before navigating so a normal customer account does
    // not appear to "reload" the login page with no explanation.
    const adminCheck = await fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (!adminCheck.ok) {
      const body = await adminCheck.json().catch(() => ({}));
      await supabase.auth.signOut();
      setError(
        body.error ??
          'This account is valid, but it is not authorized as a Payly administrator.'
      );
      setSubmitting(false);
      return;
    }

    const next = safeRedirectPath(searchParams.get('next'), '/admin/dashboard');
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-14">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded border border-line bg-white/50 p-8">
        <h1 className="font-display text-2xl italic text-ink">Admin sign in</h1>
        <p className="mt-2 text-sm text-ink-soft">Manage products, orders, and settings.</p>

        <label className="mt-6 block text-sm text-ink-soft">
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
          Password
          <input
            required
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
          className="mt-6 w-full rounded bg-ink px-5 py-3 text-sm font-medium text-paper hover:bg-emerald-dark disabled:opacity-60"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginPageInner />
    </Suspense>
  );
}
