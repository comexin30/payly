import { createServerClient } from '@supabase/ssr';
import type { CookieOptions } from '@supabase/ssr';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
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

const ALLOWED_ORIGINS_HOSTS = new Set([
  'paylyegp.store',
  'www.paylyegp.store',
  'localhost',
  '127.0.0.1',
]);

function resolveRedirectOrigin(request: NextRequest): string {
  const incomingHost = request.nextUrl.hostname;
  if (ALLOWED_ORIGINS_HOSTS.has(incomingHost)) {
    return request.nextUrl.origin;
  }
  try {
    const configured = getAuthSiteUrl();
    if (new URL(configured).hostname === incomingHost) {
      return request.nextUrl.origin;
    }
    return configured;
  } catch {
    return getAuthSiteUrl();
  }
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

  const pendingCookies: { name: string; value: string; options: CookieOptions }[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            pendingCookies.push({ name, value, options });
          });
        },
      },
    }
  );

  function redirectWithCookies(path: string) {
    const response = NextResponse.redirect(new URL(path, origin));
    pendingCookies.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    return response;
  }

  if (errorParam || errorCode) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      return redirectWithCookies(next);
    }
    return redirectWithCookies('/account/login?error=expired_link');
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        return redirectWithCookies(next);
      }
      console.error('auth callback exchangeCodeForSession failed', error.message);
      return redirectWithCookies('/account/login?error=expired_link');
    }
    return redirectWithCookies(next);
  }

  if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
    const otpType = rawType as EmailOtpType;
    let { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });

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
        return redirectWithCookies(next);
      }
      console.error('auth callback verifyOtp failed', { type: otpType, message: error.message });
      return redirectWithCookies('/account/login?error=expired_link');
    }
    return redirectWithCookies(next);
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    return redirectWithCookies(next);
  }

  return redirectWithCookies('/account/login?error=invalid_link');
}
