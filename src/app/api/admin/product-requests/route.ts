import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-requests-list:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('product_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ requests: [], unavailable: true });
    }
    console.error('admin product requests list failed', error.message);
    return NextResponse.json({ error: 'Could not load product requests.' }, { status: 500 });
  }

  return NextResponse.json({ requests: data ?? [] });
}
