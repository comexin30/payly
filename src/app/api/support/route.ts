import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { notify } from '@/lib/notifications';
import { getSettings } from '@/lib/settings';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  message: z.string().min(10).max(4000),
  order_number: z.string().max(40).optional().or(z.literal('')),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`support-submit:${ip}`, 5, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please check the form and try again.', issues: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;

  const supabase = createAdminClient();

  // If the visitor is signed in, everything is derived from their verified
  // session, never from client-supplied fields — including the email used
  // to look up an order. Without this, a signed-in user could type an
  // arbitrary email + order number belonging to a different customer, get
  // it linked to their own authenticated ticket, and use the resulting
  // ticket thread to probe whether that order exists / see its status
  // (spec §11 — authenticated support ownership must come from auth.uid(),
  // never a client-claimed email). Guest (unauthenticated) submissions
  // still use the email typed into the form, since there is no session to
  // derive one from.
  let customerId: string | null = null;
  let effectiveEmail = input.email;
  let authenticatedUserId: string | null = null;
  try {
    const sessionClient = await createServerClient();
    const {
      data: { user },
    } = await sessionClient.auth.getUser();
    if (user?.email) {
      authenticatedUserId = user.id;
      effectiveEmail = user.email;
      const { data: existingCustomer } = await supabase
        .from('customers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      customerId = existingCustomer?.id ?? null;
    }
  } catch {
    // No session / guest submission — proceed without a customer_id.
  }

  // If an order number was given, only link it if it actually belongs to
  // the effective (session-verified, if signed in) email — otherwise a
  // ticket could be used to probe for valid order numbers. Silently
  // ignore a mismatch rather than erroring, since the ticket itself is
  // still valid without the link.
  let orderId: string | null = null;
  if (input.order_number) {
    const { data: order } = await supabase
      .from('orders')
      .select('id, customer_id')
      .eq('order_number', input.order_number)
      .ilike('customer_email', effectiveEmail)
      .maybeSingle();
    if (order) {
      orderId = order.id;
      // Prefer the session-derived customer_id (already verified above);
      // only fall back to the order's customer_id for guest submissions.
      customerId = customerId ?? order.customer_id;
    }
  }

  const { data: ticket, error } = await supabase.rpc('create_support_ticket_with_message', {
    p_order_id: orderId,
    p_customer_id: customerId,
    p_name: input.name,
    p_email: effectiveEmail,
    p_message: input.message,
    p_sender_user_id: authenticatedUserId,
  }).single();

  if (error || !ticket) {
    console.error('support ticket transaction failed', error?.message);
    return NextResponse.json({ error: 'Could not submit your message. Please try again.' }, { status: 500 });
  }

  const settings = await getSettings();
  if (settings.support_email) {
    await notify({ type: 'admin_support_ticket', to: settings.support_email, orderNumber: input.order_number || '—' });
  }

  return NextResponse.json({ ok: true });
}
