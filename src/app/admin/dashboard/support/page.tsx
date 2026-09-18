'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';

interface TicketMessage { id: string; sender_type: 'customer' | 'admin'; message: string; created_at: string; }
interface Ticket {
  id: string; name: string; email: string; message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed'; response: string | null; created_at: string;
  order: { order_number: string; status: string } | null; messages: TicketMessage[];
}
const STATUSES: Ticket['status'][] = ['open', 'in_progress', 'resolved', 'closed'];

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filterStatus, setFilterStatus] = useState('');

  const load = useCallback(async (targetPage: number, status: string) => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: String(targetPage) });
      if (status) qs.set('status', status);
      const res = await fetch(`/api/admin/support?${qs}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not load support tickets.');
      setTickets(data.tickets ?? []); setPage(Number(data.page ?? targetPage)); setPages(Number(data.pages ?? 1)); setTotal(Number(data.total ?? 0));
    } catch (err) {
      setTickets([]); setError(err instanceof Error ? err.message : 'Could not load support tickets.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ page: '1' });
    if (filterStatus) qs.set('status', filterStatus);

    void fetch(`/api/admin/support?${qs}`, { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? 'Could not load support tickets.');
        return data;
      })
      .then((data) => {
        setTickets(data.tickets ?? []);
        setPage(Number(data.page ?? 1));
        setPages(Number(data.pages ?? 1));
        setTotal(Number(data.total ?? 0));
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setTickets([]);
        setError(err instanceof Error ? err.message : 'Could not load support tickets.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [filterStatus]);

  async function updateTicket(id: string, patch: Partial<{ status: Ticket['status']; response: string }>) {
    setSavingId(id); setError(null);
    try {
      const res = await fetch(`/api/admin/support/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not update this ticket.');
      await load(page, filterStatus);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update this ticket.'); }
    finally { setSavingId(null); }
  }

  async function sendReply(id: string) {
    const message = (drafts[id] ?? '').trim();
    if (!message) return;
    await updateTicket(id, { response: message });
    setDrafts((prev) => ({ ...prev, [id]: '' }));
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-2xl font-bold text-ink">Support tickets</h1><p className="mt-1 text-xs text-ink-soft">{total} total tickets</p></div>
        <label className="text-xs text-ink-soft">Status<select value={filterStatus} onChange={(e) => { setLoading(true); setError(null); setFilterStatus(e.target.value); }} className="input mt-1 w-auto py-1.5 text-xs"><option value="">All</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></label>
      </div>

      {error && <div role="alert" className="mt-5 rounded border border-danger/20 bg-red-50 p-3 text-sm text-danger">{error} <button type="button" onClick={() => load(page, filterStatus)} className="ml-2 font-semibold underline">Retry</button></div>}
      {loading && <p className="mt-6 text-sm text-ink-soft">Loading…</p>}
      {!loading && !error && tickets.length === 0 && <p className="mt-6 text-sm text-ink-soft">No tickets match this filter.</p>}

      <div className="mt-6 space-y-4">
        {tickets.map((ticket) => (
          <div key={ticket.id} className="rounded border border-line bg-white/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-sm font-medium text-ink">{ticket.name} <span className="font-normal text-ink-soft">— {ticket.email}</span></p><p className="text-xs text-ink-soft">{formatDate(ticket.created_at)}{ticket.order && ` · Order ${ticket.order.order_number} (${ticket.order.status})`}</p></div>
              <select value={ticket.status} onChange={(e) => updateTicket(ticket.id, { status: e.target.value as Ticket['status'] })} disabled={savingId === ticket.id} className="input w-auto py-1.5 text-sm">{STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select>
            </div>
            <div className="mt-3 space-y-2">
              {(ticket.messages?.length ? ticket.messages : []).map((m) => <div key={m.id} className={m.sender_type === 'admin' ? 'rounded bg-paper-dim p-3 text-sm text-ink-soft' : 'rounded border border-line bg-white/60 p-3 text-sm text-ink'}><p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{m.sender_type === 'admin' ? 'You' : ticket.name} · {formatDate(m.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{m.message}</p></div>)}
              {!ticket.messages?.length && <p className="whitespace-pre-wrap text-sm text-ink">{ticket.message}</p>}
            </div>
            <div className="mt-3 flex gap-2"><label htmlFor={`reply-${ticket.id}`} className="sr-only">Write a reply to {ticket.name}</label><textarea id={`reply-${ticket.id}`} rows={2} maxLength={4000} placeholder="Write a reply…" value={drafts[ticket.id] ?? ''} onChange={(e) => setDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))} className="input flex-1" /><button type="button" onClick={() => sendReply(ticket.id)} disabled={savingId === ticket.id || !(drafts[ticket.id] ?? '').trim()} className="btn-primary px-4 py-2 text-sm disabled:opacity-60">Send reply</button></div>
          </div>
        ))}
      </div>

      {pages > 1 && <div className="mt-5 flex items-center justify-between"><p className="text-xs text-ink-soft">Page {page} of {pages}</p><div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => load(page - 1, filterStatus)} className="btn-secondary py-2 text-xs disabled:opacity-50">← Previous</button><button type="button" disabled={page >= pages || loading} onClick={() => load(page + 1, filterStatus)} className="btn-secondary py-2 text-xs disabled:opacity-50">Next →</button></div></div>}
    </div>
  );
}
