'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';

function AdminLoginPageInner() {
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

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError('Invalid email or password.');
        return;
      }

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
        return;
      }

      const next = safeRedirectPath(searchParams.get('next'), '/admin/dashboard');
      window.location.assign(next);
    } catch (err) {
      console.error('admin login threw', err);
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-14">
      <form onSubmit={handleSubmit} className="card w-full max-w-sm p-8">
        <div className="mb-5">
          <PaylyWordmark variant="gold" className="h-6 w-auto" />
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">Admin sign in</h1>
        <p className="mt-1.5 text-sm text-ink-soft">Manage products, orders, and settings.</p>

        <label className="mt-6 block text-sm font-medium text-ink">
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input mt-1.5 font-normal"
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-ink">
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input mt-1.5 font-normal"
          />
        </label>

        {error && <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}

        <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-2.5 disabled:opacity-60">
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
