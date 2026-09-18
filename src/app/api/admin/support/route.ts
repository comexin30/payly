import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { dbErrorResponse } from '@/lib/apiError';

const PAGE_SIZE = 20;
const STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-support-read:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const url = new URL(req.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const status = url.searchParams.get('status') ?? '';
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = createAdminClient();
  let query = supabase
    .from('support_tickets')
    .select('*, order:orders(order_number, status), messages:support_messages(id, sender_type, sender_user_id, message, created_at)', { count: 'exact' });
  if (STATUSES.has(status)) query = query.eq('status', status);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('created_at', { foreignTable: 'support_messages', ascending: true })
    .range(from, to);
  if (error) return dbErrorResponse('admin support list', error, 'Could not load support tickets.', { status: 500 });

  const total = count ?? 0;
  return NextResponse.json({ tickets: data ?? [], page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), total });
}
