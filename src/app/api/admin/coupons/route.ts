import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';

const couponSchema = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9_-]+$/),
  discount_type: z.enum(['percent', 'fixed']),
  discount_value: z.number().positive(),
  min_subtotal_egp: z.number().min(0).default(0),
  max_discount_egp: z.number().positive().nullable().optional(),
  starts_at: z.string().datetime().nullable().optional(),
  expires_at: z.string().datetime().nullable().optional(),
  max_redemptions: z.number().int().positive().nullable().optional(),
  per_customer_limit: z.number().int().positive().nullable().optional(),
  active: z.boolean().default(true),
}).superRefine((v, ctx) => {
  if (v.discount_type === 'percent' && v.discount_value > 100) ctx.addIssue({ code: 'custom', message: 'Percent discount cannot exceed 100.', path: ['discount_value'] });
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-coupons-read:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const supabase = createAdminClient();
  const { data, error } = await supabase.from('coupons').select('*, coupon_redemptions(id, reversed_at)').order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Could not load coupons.' }, { status: 500 });
  return NextResponse.json({ coupons: (data ?? []).map((c) => ({ ...c, redemption_count: c.coupon_redemptions?.filter((r: { reversed_at?: string | null }) => !r.reversed_at).length ?? 0, coupon_redemptions: undefined })) });
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-coupons:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const parsed = couponSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid coupon.', issues: parsed.error.flatten() }, { status: 400 });
  const supabase = createAdminClient();
  const payload = { ...parsed.data, code: parsed.data.code.toUpperCase(), max_discount_egp: parsed.data.max_discount_egp ?? null, starts_at: parsed.data.starts_at ?? null, expires_at: parsed.data.expires_at ?? null, max_redemptions: parsed.data.max_redemptions ?? null, per_customer_limit: parsed.data.per_customer_limit ?? null };
  const { data, error } = await supabase.from('coupons').insert(payload).select().single();
  if (error) {
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'A coupon with this code already exists.' }, { status: 409 });
    return NextResponse.json({ error: 'Could not create coupon.' }, { status: 500 });
  }
  return NextResponse.json({ coupon: data });
}
