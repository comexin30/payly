import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';

const schema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-chat-reply:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Message cannot be empty.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: conversation } = await supabase
    .from('chat_conversations')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

  const { data: message, error } = await supabase
    .from('chat_messages')
    .insert({
      conversation_id: id,
      sender_type: 'admin',
      message: parsed.data.message,
    })
    .select('*')
    .single();

  if (error || !message) {
    console.error('admin chat reply failed', error?.message);
    return NextResponse.json({ error: 'Could not send reply.' }, { status: 500 });
  }

  await supabase
    .from('chat_conversations')
    .update({
      unread_admin_count: 0,
      status: 'open',
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  return NextResponse.json({ message });
}
