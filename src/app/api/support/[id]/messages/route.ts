import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { isUuid } from '@/lib/uuid';
import { notify } from '@/lib/notifications';
import { getSettings } from '@/lib/settings';

const schema = z.object({ message: z.string().min(1).max(4000) });

/**
 * Customer replies to their own support ticket. Authenticated only — the
 * ticket's ownership is derived from the session (auth.uid()), never from
 * a client-supplied email or ticket ID alone, so a signed-in customer can
 * never post into (or thereby confirm the existence of) another
 * customer's ticket (spec §11).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  if (!isUuid(resolvedParams.id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }

  const sessionClient = await createServerClient();
  const {
    data: { user },
  } = await sessionClient.auth.getUser();
  if (!user?.email) {
    return NextResponse.json({ error: 'Please sign in to reply to a support ticket.' }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`support-reply:${user.id}:${ip}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a message.' }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: customer } = await supabase.from('customers').select('id').eq('user_id', user.id).maybeSingle();

  const { data: ticket, error: ticketError } = await supabase
    .from('support_tickets')
    .select('id, customer_id, email, status')
    .eq('id', resolvedParams.id)
    .maybeSingle();

  if (ticketError || !ticket) {
    return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
  }

  // Ownership check: the ticket's customer_id must match the authenticated
  // customer's own row, or (for a ticket created before this account
  // existed / was linked) its email must match the authenticated user's
  // own verified email. Never trust anything the client claims here.
  const owns =
    (customer && ticket.customer_id === customer.id) ||
    ticket.email.toLowerCase() === user.email.toLowerCase();
  if (!owns) {
    return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
  }

  const { error: insertError } = await supabase.rpc('customer_reply_support_ticket', {
    p_ticket_id: ticket.id,
    p_sender_user_id: user.id,
    p_message: parsed.data.message,
  });
  if (insertError) {
    console.error('support reply transaction failed', insertError.message);
    return NextResponse.json({ error: 'Could not send your reply. Please try again.' }, { status: 500 });
  }

  const settings = await getSettings();
  if (settings.support_email) {
    await notify({ type: 'admin_support_ticket', to: settings.support_email, orderNumber: '—' });
  }

  return NextResponse.json({ ok: true });
}
