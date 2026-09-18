import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({ status: z.enum(['pending', 'approved', 'rejected']) });
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  const session = await getAdminSession(); if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-review-update:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = schema.safeParse(await req.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  const supabase = createAdminClient(); const { error } = await supabase.from('reviews').update({ status: parsed.data.status }).eq('id', id);
  if (error) return NextResponse.json({ error: 'Could not update review.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
