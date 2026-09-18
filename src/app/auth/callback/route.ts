import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/safeRedirect';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeRedirectPath(request.nextUrl.searchParams.get('next'), '/account/dashboard');
  if (!code) return NextResponse.redirect(new URL('/account/login?error=invalid_link', request.url));

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL('/account/login?error=expired_link', request.url));
  return NextResponse.redirect(new URL(next, request.url));
}
