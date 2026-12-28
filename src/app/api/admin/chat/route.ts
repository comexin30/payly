import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-chat-list:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data: conversations, error } = await supabase
    .from('chat_conversations')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(200);

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ conversations: [], unavailable: true });
    }
    console.error('admin chat list failed', error.message);
    return NextResponse.json({ error: 'Could not load conversations.' }, { status: 500 });
  }

  const list = conversations ?? [];
  if (list.length === 0) {
    return NextResponse.json({ conversations: [] });
  }

  const ids = list.map((c) => c.id);
  const { data: messages } = await supabase
    .from('chat_messages')
    .select('conversation_id, message, created_at')
    .in('conversation_id', ids)
    .order('created_at', { ascending: false })
    .limit(1000);

  const latestByConv = new Map<string, { message: string; created_at: string }>();
  for (const m of messages ?? []) {
    if (!latestByConv.has(m.conversation_id)) {
      latestByConv.set(m.conversation_id, { message: m.message, created_at: m.created_at });
    }
  }

  const enriched = list.map((c) => {
    const latest = latestByConv.get(c.id);
    return {
      ...c,
      last_message: latest?.message ?? null,
      last_message_at: latest?.created_at ?? c.updated_at,
    };
  });

  return NextResponse.json({ conversations: enriched });
}
