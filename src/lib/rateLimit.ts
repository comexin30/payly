import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from './supabase/admin';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Fixed-window rate limiter backed by the `check_rate_limit` Postgres
 * function (supabase/migrations/0003_phase2.sql). Deliberately NOT an
 * in-memory counter: this app is deployed serverless (Vercel/Next.js),
 * where each invocation can land on a different instance with its own
 * memory, so an in-process Map would let an attacker get a fresh limit on
 * every cold start / different instance. A single shared Postgres table
 * gives one true count no matter how many instances are running.
 *
 * `key` should describe the resource + identity being limited, e.g.
 * `order-create:<ip>` or `admin-status:<adminUserId>`.
 *
 * By default this fails OPEN (allows the request) if the rate limit check
 * itself errors — e.g. Supabase is briefly unreachable — because a broken
 * limiter should not be able to take down checkout entirely for low-risk
 * endpoints. For genuinely sensitive endpoints (payment submission, guest
 * order tracking/enumeration, admin mutations), pass `failClosed: true` so
 * a broken limiter cannot become a way to bypass abuse protection on the
 * exact endpoints that need it most (spec §22). Either way, failures are
 * logged for production monitoring.
 */
export async function checkRateLimit(
  key: string,
  maxCount: number,
  windowSeconds: number,
  options?: { failClosed?: boolean }
): Promise<RateLimitResult> {
  const failClosed = options?.failClosed ?? false;
  const failureResult: RateLimitResult = failClosed
    ? { allowed: false, retryAfterSeconds: 30 }
    : { allowed: true, retryAfterSeconds: 0 };

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .rpc('check_rate_limit', {
        p_key: key,
        p_window_seconds: windowSeconds,
        p_max_count: maxCount,
      })
      .single();

    if (error || !data) {
      console.error(`rate limit check failed, failing ${failClosed ? 'closed' : 'open'}`, error?.message);
      return failureResult;
    }

    const row = data as { allowed: boolean; retry_after_seconds: number };
    return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
  } catch (err) {
    console.error(`rate limit check threw, failing ${failClosed ? 'closed' : 'open'}`, err);
    return failureResult;
  }
}

/**
 * Client IP extraction for rate limiting. `x-forwarded-for` is
 * client-settable and cannot be trusted directly — anyone can send
 * `X-Forwarded-For: 1.2.3.4` and get a fresh rate-limit bucket on every
 * request. On Vercel (the intended default deployment target), the
 * platform sets `x-vercel-forwarded-for` / `x-real-ip` itself, overwriting
 * whatever the client sent, so those are trustworthy. We prefer those; if
 * neither is present (e.g. a different host, or local dev behind no
 * proxy), we fall back to the *last* entry of `x-forwarded-for` — that's
 * the IP the proxy chain itself appended closest to our server, which is
 * harder (though not impossible, depending on the deployment topology) for
 * a client to spoof than the first (client-controlled) entry — and finally
 * to 'unknown', which still rate-limits (as a single shared bucket) rather
 * than allowing indefinite bypass.
 */
export function getIpFromHeaders(headers: Headers): string {
  const vercelIp = headers.get('x-vercel-forwarded-for');
  if (vercelIp) return vercelIp.split(',')[0].trim();

  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp.trim();

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return 'unknown';
}

export function getClientIp(req: NextRequest): string {
  return getIpFromHeaders(req.headers);
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: 'Too many requests. Please wait a moment and try again.' },
    { status: 429, headers: { 'Retry-After': String(Math.max(1, retryAfterSeconds)) } }
  );
}
