import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({ active: z.boolean().optional(), expires_at: z.string().datetime().nullable().optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-coupon-update:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid update.' }, { status: 400 });
  const { error } = await createAdminClient().from('coupons').update(parsed.data).eq('id', id);
  if (error) return NextResponse.json({ error: 'Could not update coupon.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-coupon-delete:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();

  // Remove linked redemption rows first so historical orders keep their own
  // coupon_code / discount_egp snapshots without hitting ON DELETE RESTRICT.
  const { error: redemptionError } = await supabase
    .from('coupon_redemptions')
    .delete()
    .eq('coupon_id', id);
  if (redemptionError) {
    return NextResponse.json({ error: 'Could not clear coupon redemption records.' }, { status: 500 });
  }

  const { data, error } = await supabase
    .from('coupons')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Could not delete coupon.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 });

  return NextResponse.json({ ok: true });
}
