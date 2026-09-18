'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { safeRedirectPath } from '@/lib/safeRedirect';

function CustomerLoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const callbackError = searchParams.get('error');
  const callbackMessage = callbackError === 'expired_link' ? 'That sign-in or confirmation link expired. Please request a new one or sign in again.' : callbackError === 'invalid_link' ? 'That sign-in link is invalid.' : null;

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
    <div className="container-page flex min-h-[calc(100vh-150px)] items-center justify-center py-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-white shadow-soft lg:grid-cols-[.9fr_1.1fr]">
        <div className="hidden bg-gradient-to-br from-[#24105f] via-[#39138f] to-[#6431d6] p-10 text-white lg:block">
          <p className="text-lg font-extrabold">Payly</p>
          <h2 className="mt-20 text-2xl font-extrabold leading-tight">Welcome back!</h2>
          <p className="mt-3 text-sm leading-6 text-white/70">Sign in to your account to continue.</p>
          <ul className="mt-12 space-y-5 text-sm text-white/85">
            <li>✓ Track your orders</li><li>✓ View subscription delivery details</li><li>✓ Contact support about an order</li>
          </ul>
        </div>
        <form onSubmit={handleSubmit} className="p-7 sm:p-10">
        <div className="border-b border-line pb-3 text-center text-sm font-semibold text-purple">Sign in</div>
        <h1 className="mt-7 text-2xl font-extrabold tracking-tight text-ink">Welcome back!</h1>
        <p className="mt-2 text-sm text-ink-soft">View your orders and payment status.</p>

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
        <div className="mt-2 text-right"><Link href="/account/forgot-password" className="text-xs text-purple hover:underline">Forgot password?</Link></div>

        {(error || callbackMessage) && <p role="alert" className="mt-4 text-sm text-danger">{error || callbackMessage}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary mt-6 w-full"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="mt-4 text-center text-xs text-ink-soft">
          No account yet?{' '}
          <Link href="/account/signup" className="text-emerald-dark hover:underline">
            Create one
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-ink-soft">
          You can also{' '}
          <Link href="/orders" className="text-emerald-dark hover:underline">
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
