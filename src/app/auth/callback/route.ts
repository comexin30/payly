import { NextRequest, NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { getAuthSiteUrl } from '@/lib/authRedirect';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'recovery',
  'signup',
  'invite',
  'magiclink',
  'email_change',
  'email',
]);

function resolveRedirectOrigin(request: NextRequest): string {
  const host = request.nextUrl.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return request.nextUrl.origin;
  }
  return getAuthSiteUrl();
}

// Prevent email security scanners/prefetchers sending HEAD probes from falling
// through to GET and consuming single-use PKCE or OTP recovery tokens.
export async function HEAD() {
  return new NextResponse(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  const rawType = params.get('type');
  const rawNext = params.get('next');
  const errorParam = params.get('error');
  const errorCode = params.get('error_code');
  const origin = resolveRedirectOrigin(request);

  const defaultNext = rawType === 'recovery' ? '/account/reset-password' : '/account/dashboard';
  const next = safeRedirectPath(rawNext, defaultNext);

  const supabase = await createClient();

  if (errorParam || errorCode) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      return NextResponse.redirect(new URL(next, origin));
    }
    return NextResponse.redirect(new URL('/account/login?error=expired_link', origin));
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // If a browser double-request or prefetch already exchanged this code,
      // proceed normally instead of falsely showing "expired link".
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        return NextResponse.redirect(new URL(next, origin));
      }
      console.error('auth callback exchangeCodeForSession failed', error.message);
      return NextResponse.redirect(new URL('/account/login?error=expired_link', origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
    const otpType = rawType as EmailOtpType;
    let { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });

    // Newer Supabase Auth templates may emit signup confirmation hashes as type='email'.
    if (error && otpType === 'signup') {
      const retry = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'email',
      });
      error = retry.error;
    }

    if (error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        return NextResponse.redirect(new URL(next, origin));
      }
      console.error('auth callback verifyOtp failed', { type: otpType, message: error.message });
      return NextResponse.redirect(new URL('/account/login?error=expired_link', origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(new URL('/account/login?error=invalid_link', origin));
}
