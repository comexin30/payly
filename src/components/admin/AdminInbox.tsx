'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { ChatConversation, ChatMessage, ProductRequest } from '@/lib/types';

type Tab = 'chats' | 'requests';

export function AdminInbox() {
  const [tab, setTab] = useState<Tab>('chats');
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/chat', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (data.unavailable) {
        setUnavailable(true);
        setConversations([]);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? 'Could not load chats.');
      setConversations(data.conversations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chats.');
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/product-requests', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (data.unavailable) {
        setUnavailable(true);
        setRequests([]);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? 'Could not load requests.');
      setRequests(data.requests ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load requests.');
    }
  }, []);

  const loadThread = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/admin/chat/${id}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not load conversation.');
      setMessages(data.messages ?? []);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, unread_admin_count: 0 } : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load conversation.');
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await Promise.all([loadConversations(), loadRequests()]);
      if (mounted) setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [loadConversations, loadRequests]);

  // Realtime subscriptions for admin inbox (postgres_changes + broadcast fallback)
  useEffect(() => {
    if (unavailable) return;
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const adminChannel = supabase
      .channel('payly-chat-admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_conversations' }, () => {
        loadConversations();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
        const msg = payload.new as ChatMessage;
        if (msg.conversation_id === activeIdRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
        loadConversations();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_requests' }, () => {
        loadRequests();
      })
      .on('broadcast', { event: 'refresh' }, () => {
        loadConversations();
        if (activeIdRef.current) loadThread(activeIdRef.current);
      })
      .subscribe();

    return () => {
      supabase?.removeChannel(adminChannel);
    };
  }, [unavailable, loadConversations, loadRequests, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeId]);

  // Polling fallback every 12s while page is open
  useEffect(() => {
    if (unavailable) return;
    const id = window.setInterval(() => {
      loadConversations();
      loadRequests();
      if (activeIdRef.current) loadThread(activeIdRef.current);
    }, 12000);
    return () => window.clearInterval(id);
  }, [unavailable, loadConversations, loadRequests, loadThread]);

  function flash(text: string, kind: 'ok' | 'warn' | 'err' = 'ok') {
    setToast({ kind, text });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), kind === 'ok' ? 6000 : 9000);
  }

  async function selectConversation(id: string) {
    setActiveId(id);
    setError(null);
    await loadThread(id);
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !reply.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/chat/${activeId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not send reply.');
      const sentMsg = data.message as ChatMessage;
      setMessages((prev) => (prev.some((m) => m.id === sentMsg.id) ? prev : [...prev, sentMsg]));
      setReply('');
      loadConversations();

      // Broadcast directly to the customer's open widget channel
      try {
        const supabase = createClient();
        const ch = supabase.channel(`payly-chat-${activeId}`);
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            ch.send({ type: 'broadcast', event: 'message', payload: sentMsg }).finally(() => {
              supabase.removeChannel(ch);
            });
          }
        });
      } catch {
        // Fallback polling covers this
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reply.');
    } finally {
      setSending(false);
    }
  }

  async function toggleStatus(conv: ChatConversation) {
    const nextStatus = conv.status === 'open' ? 'closed' : 'open';
    const res = await fetch(`/api/admin/chat/${conv.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.conversation) {
      setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, status: data.conversation.status } : c)));
      flash(`Conversation marked as ${nextStatus}.`);
    } else {
      setError(data.error ?? 'Could not update conversation.');
    }
  }

  async function deleteConversation(id: string) {
    if (!window.confirm('Delete this conversation and all its messages permanently?')) return;
    const res = await fetch(`/api/admin/chat/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
      }
      flash('Conversation deleted.');
    } else {
      setError('Could not delete conversation.');
    }
  }

  async function updateRequestStatus(id: string, status: ProductRequest['status'], retryEmail = false) {
    setUpdatingRequestId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/product-requests/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, retryEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error ?? 'Could not update request status.';
        setError(msg);
        flash(msg, 'err');
        return;
      }
      if (data.request) {
        setRequests((prev) => prev.map((r) => (r.id === id ? (data.request as ProductRequest) : r)));
      } else {
        setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      }

      if (data.warning) {
        flash(String(data.warning), 'warn');
      } else if (data.message) {
        flash(String(data.message), 'ok');
      } else {
        flash('Request status updated.', 'ok');
      }
    } catch {
      flash('Network error while updating request.', 'err');
    } finally {
      setUpdatingRequestId(null);
    }
  }

  async function deleteRequest(id: string) {
    if (!window.confirm('Delete this request permanently?')) return;
    const res = await fetch(`/api/admin/product-requests/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRequests((prev) => prev.filter((r) => r.id !== id));
      flash('Request deleted.');
    } else {
      setError('Could not delete request.');
    }
  }

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;
  const totalUnread = conversations.reduce((sum, c) => sum + (c.unread_admin_count ?? 0), 0);
  const newRequests = requests.filter((r) => r.status === 'new').length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Live Chat &amp; Requests</h1>
          <p className="mt-1 text-xs text-ink-soft">
            Reply to visitors in real time and manage requested apps, games, and suggestions.
          </p>
        </div>
        {toast && (
          <span
            role={toast.kind === 'err' ? 'alert' : 'status'}
            className={`max-w-lg rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              toast.kind === 'err'
                ? 'border-danger/40 bg-danger-bg text-danger'
                : toast.kind === 'warn'
                ? 'border-gold/45 bg-gold-light text-gold'
                : 'border-accent/40 bg-accent-pale text-accent-bright'
            }`}
          >
            {toast.text}
          </span>
        )}
      </div>

      {unavailable && (
        <div className="mt-5 rounded-xl border border-gold/40 bg-gold-light p-4 text-sm text-ink">
          Live chat tables are not initialized yet. Run <code className="rounded bg-recessed px-1.5 py-0.5 text-xs">RUN_THIS_IN_SUPABASE_0023.sql</code> in your Supabase SQL Editor to enable real-time chat and product requests.
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-bg px-4 py-2.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setTab('chats')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === 'chats'
              ? 'bg-accent text-on-accent'
              : 'border border-line bg-surface text-ink-soft hover:bg-recessed hover:text-ink'
          }`}
        >
          Live Chats
          {totalUnread > 0 && (
            <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">
              {totalUnread}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === 'requests'
              ? 'bg-accent text-on-accent'
              : 'border border-line bg-surface text-ink-soft hover:bg-recessed hover:text-ink'
          }`}
        >
          App Requests / Suggestions
          {newRequests > 0 && (
            <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">
              {newRequests}
            </span>
          )}
        </button>
      </div>

      {tab === 'chats' ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="card max-h-[600px] overflow-y-auto divide-y divide-line">
            {loading ? (
              <p className="p-5 text-center text-xs text-ink-soft">Loading conversations…</p>
            ) : conversations.length === 0 ? (
              <p className="p-5 text-center text-xs text-ink-soft">No live chat conversations yet.</p>
            ) : (
              conversations.map((conv) => {
                const selected = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    className={`w-full p-4 text-left transition ${
                      selected ? 'bg-accent-pale/60' : 'hover:bg-recessed/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{conv.visitor_name}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {conv.unread_admin_count > 0 && (
                          <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-on-accent">
                            {conv.unread_admin_count}
                          </span>
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            conv.status === 'open'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-recessed text-ink-muted'
                          }`}
                        >
                          {conv.status}
                        </span>
                      </div>
                    </div>
                    {conv.visitor_email && (
                      <p className="mt-0.5 truncate text-[11px] text-ink-muted">{conv.visitor_email}</p>
                    )}
                    <p className="mt-1.5 truncate text-xs text-ink-soft">
                      {conv.last_message || 'No messages yet'}
                    </p>
                    <p className="mt-1 text-[10px] text-ink-muted">
                      {new Date(conv.last_message_at ?? conv.updated_at).toLocaleString()}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="card flex h-[600px] flex-col overflow-hidden">
            {!activeConv ? (
              <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-ink-soft">
                Select a conversation on the left to view messages and reply.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-recessed/40 px-5 py-3.5">
                  <div>
                    <h2 className="text-sm font-bold text-ink">{activeConv.visitor_name}</h2>
                    <p className="text-[11px] text-ink-muted">
                      {activeConv.visitor_email || 'Guest visitor'} · Started {new Date(activeConv.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleStatus(activeConv)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      {activeConv.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConversation(activeConv.id)}
                      className="rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-bg"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {messages.length === 0 ? (
                    <p className="text-center text-xs text-ink-soft">No messages in this thread yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.sender_type === 'admin' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            m.sender_type === 'admin'
                              ? 'bg-accent text-on-accent'
                              : 'border border-line bg-recessed text-ink'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.message}</p>
                          <p
                            className={`mt-1 text-[10px] ${
                              m.sender_type === 'admin' ? 'text-on-accent/70' : 'text-ink-muted'
                            }`}
                          >
                            {m.sender_type === 'admin' ? 'You' : activeConv.visitor_name} ·{' '}
                            {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={bottomRef} />
                </div>

                <form onSubmit={sendReply} className="flex items-center gap-2 border-t border-line bg-surface p-3.5">
                  <input
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Type a reply…"
                    className="input flex-1 text-sm"
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    disabled={sending || !reply.trim()}
                    className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
                  >
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="card mt-5 overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-recessed text-left text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Requested App / Product</th>
                <th className="px-4 py-3">Details / Notes</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reward / Email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-ink-soft">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && requests.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-ink-soft">
                    No product requests yet.
                  </td>
                </tr>
              )}
              {!loading &&
                requests.map((req) => {
                  const busy = updatingRequestId === req.id;
                  return (
                    <tr key={req.id}>
                      <td className="px-4 py-3 font-semibold text-ink">{req.product_name}</td>
                      <td className="max-w-xs px-4 py-3 text-xs text-ink-soft whitespace-pre-wrap">
                        {req.details || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-soft">{req.contact_info || '—'}</td>
                      <td className="px-4 py-3 text-xs text-ink-muted">
                        {new Date(req.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {req.coupon_code ? (
                          <div className="space-y-1">
                            <span className="inline-block rounded border border-accent/35 bg-accent-pale px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-bright">
                              {req.coupon_code}
                            </span>
                            {req.email_sent_at ? (
                              <span
                                title={`Sent to ${req.email_sent_to ?? 'user'} on ${new Date(req.email_sent_at).toLocaleString()}`}
                                className="block text-[11px] font-medium text-emerald-400"
                              >
                                Email sent
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  title={req.email_error ?? 'Email was not sent'}
                                  className="text-[11px] font-medium text-gold"
                                >
                                  Email failed
                                </span>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => updateRequestStatus(req.id, 'added', true)}
                                  className="text-[11px] font-semibold text-accent underline hover:text-accent-bright disabled:opacity-60"
                                >
                                  Retry email
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <select
                            value={req.status}
                            disabled={busy}
                            onChange={(e) => updateRequestStatus(req.id, e.target.value as ProductRequest['status'])}
                            className="rounded-lg border border-line bg-recessed px-2 py-1 text-xs text-ink disabled:opacity-60"
                          >
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="added">Added</option>
                          </select>
                          {busy && (
                            <span className="text-[10px] text-accent">Saving &amp; sending…</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => deleteRequest(req.id)}
                          className="text-xs font-semibold text-danger hover:underline disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
