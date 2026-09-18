import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

/**
 * Lightweight post-login check used by the admin sign-in screen.
 * Supabase Auth accepting a password only proves the account is valid;
 * admin access additionally requires membership in admin_users.
 */
export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(`admin-session:${getClientIp(req)}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json(
        { error: 'This account is signed in, but it does not have admin access.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ admin: { email: session.email, role: session.role } });
  } catch (error) {
    console.error('admin session check failed', error);
    return NextResponse.json(
      { error: 'Admin access could not be verified. Check the server Supabase configuration.' },
      { status: 500 }
    );
  }
}
