'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { PaylyWordmark } from '@/components/PaylyWordmark';

function CustomerLoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const callbackError = searchParams.get('error');
  const callbackMessage =
    callbackError === 'expired_link'
      ? 'That sign-in or confirmation link expired. Please request a new one or sign in again.'
      : callbackError === 'invalid_link'
      ? 'That sign-in link is invalid.'
      : null;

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

    const next = safeRedirectPath(searchParams.get('next'), '/account/dashboard');
    router.push(next);
    router.refresh();
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-150px)] items-center justify-center py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-soft lg:grid-cols-[0.92fr_1.08fr]">
        <div className="hidden flex-col justify-between border-r border-accent/20 bg-obsidian p-10 text-ink lg:flex">
          <div>
            <PaylyWordmark variant="gold" className="h-7 w-auto" />
            <h2 className="mt-16 font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink">
              Welcome back.
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              Sign in to manage orders, review delivery details, and reach support.
            </p>
          </div>
          <ul className="space-y-3 border-t border-line pt-6 text-sm text-ink-soft">
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>Track every order status</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>View subscription delivery details</li>
            <li className="flex items-center gap-2.5"><span className="text-accent">✓</span>Contact support about an order</li>
          </ul>
        </div>

        <form onSubmit={handleSubmit} className="p-7 sm:p-10">
          <div className="mb-6 lg:hidden">
            <PaylyWordmark variant="gold" className="h-6 w-auto" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">Sign in</h1>
          <p className="mt-1.5 text-sm text-ink-soft">View your orders and payment status.</p>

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
          <div className="mt-2.5 text-right">
            <Link href="/account/forgot-password" className="text-xs font-medium text-accent hover:underline">
              Forgot password?
            </Link>
          </div>

          {(error || callbackMessage) && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-sm text-danger">
              {error || callbackMessage}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-2.5">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <p className="mt-5 text-center text-xs text-ink-soft">
            No account yet?{' '}
            <Link href="/account/signup" className="font-semibold text-accent hover:underline">
              Create one
            </Link>
          </p>
          <p className="mt-2 text-center text-xs text-ink-soft">
            You can also{' '}
            <Link href="/orders" className="font-semibold text-accent hover:underline">
              track an order as a guest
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
