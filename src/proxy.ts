import { createServerClient } from '@supabase/ssr';
import type { CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isTrustedOrigin(request: NextRequest): boolean {
  const originHeader = request.headers.get('origin') ?? request.headers.get('referer');
  if (!originHeader) return true;

  try {
    return new URL(originHeader).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

function makeCsp(nonce: string) {
  const isDev = process.env.NODE_ENV === 'development';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let supabaseOrigin = 'https://*.supabase.co';
  try {
    if (supabaseUrl) supabaseOrigin = new URL(supabaseUrl).origin;
  } catch {
    // Keep the narrow Supabase wildcard fallback when env is not configured yet.
  }
  const realtimeHost = supabaseOrigin.replace(/^https?:\/\//, '');

  return [
    "default-src 'self'",
    `connect-src 'self' ${supabaseOrigin} wss://${realtimeHost}`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabaseOrigin}`,
    "font-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join('; ');
}

function withCsp(response: NextResponse, csp: string) {
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = makeCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('x-pathname', request.nextUrl.pathname);
  requestHeaders.set('Content-Security-Policy', csp);

  if (
    request.nextUrl.pathname.startsWith('/api/') &&
    UNSAFE_METHODS.has(request.method) &&
    !isTrustedOrigin(request)
  ) {
    return withCsp(NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 }), csp);
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  // Public storefront pages need the nonce/CSP but do not need an auth call.
  const needsAuthRefresh =
    request.nextUrl.pathname.startsWith('/admin/dashboard') ||
    request.nextUrl.pathname.startsWith('/account/dashboard') ||
    request.nextUrl.pathname.startsWith('/api/');

  if (!needsAuthRefresh) return withCsp(response, csp);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (request.nextUrl.pathname.startsWith('/admin/dashboard') && !user) {
    const loginUrl = new URL('/admin/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return withCsp(NextResponse.redirect(loginUrl), csp);
  }

  if (request.nextUrl.pathname.startsWith('/account/dashboard')) {
    if (!user) {
      const loginUrl = new URL('/account/login', request.url);
      loginUrl.searchParams.set('next', request.nextUrl.pathname);
      return withCsp(NextResponse.redirect(loginUrl), csp);
    }
    if (!user.email_confirmed_at) {
      const loginUrl = new URL('/account/login?error=unverified', request.url);
      return withCsp(NextResponse.redirect(loginUrl), csp);
    }
  }

  return withCsp(response, csp);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
