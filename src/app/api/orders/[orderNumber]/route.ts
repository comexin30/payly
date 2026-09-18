import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

/**
 * Legacy endpoint intentionally disabled. Customer email must never be placed
 * in a query string. Use POST /api/orders/lookup to exchange order number +
 * email for the order's high-entropy guest tracking token.
 */
export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(`legacy-order-route:${getClientIp(req)}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  return NextResponse.json(
    { error: 'This legacy tracking endpoint is disabled. Use the secure order lookup form.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  );
}
