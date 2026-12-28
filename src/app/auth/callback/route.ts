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

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  const rawType = params.get('type');
  const rawNext = params.get('next');
  const origin = resolveRedirectOrigin(request);

  const defaultNext = rawType === 'recovery' ? '/account/reset-password' : '/account/dashboard';
  const next = safeRedirectPath(rawNext, defaultNext);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL('/account/login?error=expired_link', origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType as EmailOtpType,
    });
    if (error) {
      return NextResponse.redirect(new URL('/account/login?error=expired_link', origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(new URL('/account/login?error=invalid_link', origin));
}
