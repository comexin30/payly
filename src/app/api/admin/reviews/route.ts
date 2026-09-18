import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-reviews:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const supabase = createAdminClient();
  const { data, error } = await supabase.from('reviews').select('*, product:products(name), order:orders(order_number)').order('created_at', { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: 'Could not load reviews.' }, { status: 500 });
  return NextResponse.json({ reviews: data ?? [] });
}
