import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  productName: z.string().trim().min(2).max(160),
  details: z.string().trim().max(2000).optional().or(z.literal('')),
  contactInfo: z.string().trim().max(160).optional().or(z.literal('')),
  sessionId: z.string().trim().max(120).optional().or(z.literal('')),
});

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`product-request:${getClientIp(req)}`, 15, 60);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter the app or product name.' }, { status: 400 });
  }

  let userId: string | null = null;
  try {
    const authClient = await createClient();
    const { data: { user } } = await authClient.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    userId = null;
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('product_requests')
    .insert({
      user_id: userId,
      guest_session_id: parsed.data.sessionId || null,
      product_name: parsed.data.productName,
      details: parsed.data.details || null,
      contact_info: parsed.data.contactInfo || null,
      status: 'new',
    })
    .select('id, product_name, status, created_at')
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ error: 'Request form is being initialized. Please try again soon.', unavailable: true }, { status: 503 });
    }
    console.error('product request insert failed', error.message);
    return NextResponse.json({ error: 'Could not save your request.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, request: data });
}
