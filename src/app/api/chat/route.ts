import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';

const sessionIdSchema = z.string().trim().min(8).max(120).regex(/^[a-zA-Z0-9_-]+$/);

const createConversationSchema = z.object({
  sessionId: sessionIdSchema,
  visitorName: z.string().trim().min(1).max(100),
  visitorEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
  message: z.string().trim().min(1).max(2000).optional(),
});

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(`chat-read:${getClientIp(req)}`, 120, 60);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const rawSession = req.nextUrl.searchParams.get('sessionId') ?? '';
  const parsed = sessionIdSchema.safeParse(rawSession);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid session ID.' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: conversation, error } = await supabase
    .from('chat_conversations')
    .select('id, visitor_name, visitor_email, status, created_at, updated_at')
    .eq('guest_session_id', parsed.data)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ conversation: null, messages: [], unavailable: true });
    }
    console.error('chat get conversation failed', error.message);
    return NextResponse.json({ error: 'Could not load conversation.' }, { status: 500 });
  }

  if (!conversation) {
    return NextResponse.json({ conversation: null, messages: [] });
  }

  const { data: messages, error: msgError } = await supabase
    .from('chat_messages')
    .select('id, conversation_id, sender_type, message, created_at')
    .eq('conversation_id', conversation.id)
    .order('created_at', { ascending: true })
    .limit(200);

  if (msgError) {
    if (isMissingTableError(msgError)) {
      return NextResponse.json({ conversation: null, messages: [], unavailable: true });
    }
    console.error('chat get messages failed', msgError.message);
    return NextResponse.json({ error: 'Could not load messages.' }, { status: 500 });
  }

  return NextResponse.json({ conversation, messages: messages ?? [] });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(`chat-create:${getClientIp(req)}`, 20, 60);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = createConversationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please check your name and message.' }, { status: 400 });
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

  // Reuse an open conversation for this session if one already exists
  const { data: existing, error: existingErr } = await supabase
    .from('chat_conversations')
    .select('id, visitor_name, visitor_email, status, created_at, updated_at, unread_admin_count')
    .eq('guest_session_id', parsed.data.sessionId)
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingErr) {
    if (isMissingTableError(existingErr)) {
      return NextResponse.json({ error: 'Live chat is being initialized. Please try again soon.', unavailable: true }, { status: 503 });
    }
    console.error('chat check existing failed', existingErr.message);
    return NextResponse.json({ error: 'Could not start chat.' }, { status: 500 });
  }

  let conversation = existing;

  if (!conversation) {
    const { data: created, error: createErr } = await supabase
      .from('chat_conversations')
      .insert({
        user_id: userId,
        guest_session_id: parsed.data.sessionId,
        visitor_name: parsed.data.visitorName,
        visitor_email: parsed.data.visitorEmail ? parsed.data.visitorEmail : null,
        status: 'open',
        unread_admin_count: parsed.data.message ? 1 : 0,
      })
      .select('id, visitor_name, visitor_email, status, created_at, updated_at, unread_admin_count')
      .single();

    if (createErr || !created) {
      if (isMissingTableError(createErr)) {
        return NextResponse.json({ error: 'Live chat is being initialized. Please try again soon.', unavailable: true }, { status: 503 });
      }
      console.error('chat create conversation failed', createErr?.message);
      return NextResponse.json({ error: 'Could not start chat.' }, { status: 500 });
    }
    conversation = created;
  }

  let createdMessage = null;
  if (parsed.data.message) {
    const { data: msg, error: msgErr } = await supabase
      .from('chat_messages')
      .insert({
        conversation_id: conversation.id,
        sender_type: 'user',
        message: parsed.data.message,
      })
      .select('id, conversation_id, sender_type, message, created_at')
      .single();

    if (msgErr) {
      console.error('chat insert initial message failed', msgErr.message);
      return NextResponse.json({ error: 'Could not send message.' }, { status: 500 });
    }
    createdMessage = msg;

    if (existing) {
      await supabase
        .from('chat_conversations')
        .update({
          unread_admin_count: (existing.unread_admin_count ?? 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', conversation.id);
    }
  }

  const { data: messages } = await supabase
    .from('chat_messages')
    .select('id, conversation_id, sender_type, message, created_at')
    .eq('conversation_id', conversation.id)
    .order('created_at', { ascending: true })
    .limit(200);

  return NextResponse.json({
    conversation: {
      id: conversation.id,
      visitor_name: conversation.visitor_name,
      visitor_email: conversation.visitor_email,
      status: conversation.status,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
    },
    messages: messages ?? (createdMessage ? [createdMessage] : []),
    message: createdMessage,
  });
}
