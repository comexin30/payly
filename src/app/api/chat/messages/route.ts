import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const schema = z.object({
  conversationId: z.string().uuid(),
  sessionId: z.string().trim().min(8).max(120).regex(/^[a-zA-Z0-9_-]+$/),
  message: z.string().trim().min(1).max(2000),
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
  const rl = await checkRateLimit(`chat-msg:${getClientIp(req)}`, 40, 60);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid message.' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: conversation, error: convErr } = await supabase
    .from('chat_conversations')
    .select('id, guest_session_id, status, unread_admin_count')
    .eq('id', parsed.data.conversationId)
    .maybeSingle();

  if (convErr) {
    if (isMissingTableError(convErr)) {
      return NextResponse.json({ error: 'Live chat is not ready yet.', unavailable: true }, { status: 503 });
    }
    console.error('chat message lookup failed', convErr.message);
    return NextResponse.json({ error: 'Could not send message.' }, { status: 500 });
  }

  if (!conversation || conversation.guest_session_id !== parsed.data.sessionId) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }

  if (conversation.status !== 'open') {
    return NextResponse.json({ error: 'This conversation is closed.' }, { status: 409 });
  }

  const { data: message, error: msgErr } = await supabase
    .from('chat_messages')
    .insert({
      conversation_id: conversation.id,
      sender_type: 'user',
      message: parsed.data.message,
    })
    .select('id, conversation_id, sender_type, message, created_at')
    .single();

  if (msgErr || !message) {
    console.error('chat insert message failed', msgErr?.message);
    return NextResponse.json({ error: 'Could not send message.' }, { status: 500 });
  }

  await supabase
    .from('chat_conversations')
    .update({
      unread_admin_count: (conversation.unread_admin_count ?? 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversation.id);

  return NextResponse.json({ message });
}
