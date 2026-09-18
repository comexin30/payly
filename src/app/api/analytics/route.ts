import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';

const schema = z.object({
  event_type: z.enum(['page_view', 'product_view', 'checkout_started']),
  session_id: z.string().uuid().optional().or(z.literal('')),
  product_id: z.string().optional(),
  path: z.string().max(500).optional(),
  metadata: z.record(z.unknown()).optional().refine((value) => !value || (Object.keys(value).length <= 25 && JSON.stringify(value).length <= 2048), { message: 'Analytics metadata is too large.' }),
});

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`analytics:${getClientIp(req)}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const input = parsed.data;
  if (input.product_id && !isUuid(input.product_id)) return NextResponse.json({ ok: false }, { status: 400 });

  const supabase = createAdminClient();
  const { error } = await supabase.from('analytics_events').insert({
    event_type: input.event_type,
    session_id: input.session_id || null,
    product_id: input.product_id || null,
    path: input.path ?? null,
    metadata: input.metadata ?? {},
  });
  if (error) console.error('analytics event insert failed', error.message);
  return new NextResponse(null, { status: 204 });
}
