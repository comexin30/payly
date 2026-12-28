import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';

const patchSchema = z.object({
  status: z.enum(['open', 'closed']),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-chat-read:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data: conversation, error } = await supabase
    .from('chat_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('admin chat get failed', error.message);
    return NextResponse.json({ error: 'Could not load conversation.' }, { status: 500 });
  }
  if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

  const { data: messages, error: msgError } = await supabase
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true })
    .limit(500);

  if (msgError) {
    console.error('admin chat messages load failed', msgError.message);
    return NextResponse.json({ error: 'Could not load messages.' }, { status: 500 });
  }

  if (conversation.unread_admin_count > 0) {
    await supabase
      .from('chat_conversations')
      .update({ unread_admin_count: 0 })
      .eq('id', id);
  }

  return NextResponse.json({
    conversation: { ...conversation, unread_admin_count: 0 },
    messages: messages ?? [],
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-chat-write:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Could not update conversation.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

  return NextResponse.json({ conversation: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-chat-delete:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('chat_conversations')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Could not delete conversation.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

  return NextResponse.json({ ok: true });
}
