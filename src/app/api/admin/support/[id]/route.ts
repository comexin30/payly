import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { notify } from '@/lib/notifications';
import { dbErrorResponse } from '@/lib/apiError';
import { isUuid } from '@/lib/uuid';

const schema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  response: z.string().trim().min(1).max(4000).optional(),
}).refine((value) => Boolean(value.status || value.response), { message: 'Provide a status or a reply.' });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-support-write:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid update.' }, { status: 400 });

  // response/responded_by/responded_at are kept in sync for backward
  // compatibility only; support_messages is the real conversation history
  // (see supabase/migrations/0006_production_hardening.sql).
  const update: Record<string, unknown> = {};
  if (parsed.data.status) update.status = parsed.data.status;
  if (parsed.data.response) {
    update.response = parsed.data.response;
    update.responded_by = session.userId;
    update.responded_at = new Date().toISOString();
  }

  const supabase = createAdminClient();

  let data;
  let error;
  if (parsed.data.response) {
    const result = await supabase.rpc('admin_reply_support_ticket', {
      p_ticket_id: resolvedParams.id,
      p_actor: session.userId,
      p_response: parsed.data.response,
      p_status: parsed.data.status ?? 'in_progress',
    }).single();
    data = result.data; error = result.error;
  } else {
    const result = await supabase.from('support_tickets').update(update).eq('id', resolvedParams.id).select().single();
    data = result.data; error = result.error;
  }

  if (error) return dbErrorResponse('admin support update', error, 'Could not update this ticket.');
  if (parsed.data.response && data) await notify({ type: 'support_response', to: data.email, message: parsed.data.response, ticketId: data.id });

  return NextResponse.json({ ticket: data });
}
