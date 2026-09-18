import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';

/**
 * Returns a short-lived (5 minute) signed URL for a payment screenshot.
 * Payment screenshots live in a PRIVATE bucket and only the storage path is
 * ever persisted in the database (spec §9) — a signed URL is generated
 * fresh, on demand, only after verifying the caller is an authenticated
 * admin, and is never cached or stored.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-screenshot:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();

  const { data: payment, error } = await supabase
    .from('payments')
    .select('screenshot_path')
    .eq('id', resolvedParams.id)
    .maybeSingle();

  if (error || !payment || !payment.screenshot_path) {
    return NextResponse.json({ error: 'No screenshot on file for this payment.' }, { status: 404 });
  }

  const { data: signed, error: signError } = await supabase.storage
    .from('payment-screenshots')
    .createSignedUrl(payment.screenshot_path, 5 * 60);

  if (signError || !signed) {
    return NextResponse.json({ error: 'Could not generate a link for this screenshot.' }, { status: 500 });
  }

  return NextResponse.json({ url: signed.signedUrl, expires_in_seconds: 300 });
}
