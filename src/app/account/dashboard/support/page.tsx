import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import { SupportReplyForm } from '@/components/SupportReplyForm';

export const metadata: Metadata = { title: 'My support tickets', robots: { index: false, follow: false } };

interface TicketMessageRow {
  id: string;
  sender_type: 'customer' | 'admin';
  message: string;
  created_at: string;
}

interface TicketRow {
  id: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  response: string | null;
  created_at: string;
  responded_at: string | null;
  order: { order_number: string } | null;
  support_messages: TicketMessageRow[];
}

const STATUS_LABEL: Record<TicketRow['status'], string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export default async function AccountSupportPage() {
  // Bound to the visitor's own session cookie — RLS
  // (support_tickets_owner_or_admin) scopes this to tickets tied to their
  // customer_id or matching email; there is no ID taken from the request.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('support_tickets')
    .select(
      'id, message, status, response, created_at, responded_at, order:orders(order_number), support_messages(id, sender_type, message, created_at)'
    )
    .order('created_at', { ascending: false })
    .order('created_at', { foreignTable: 'support_messages', ascending: true });

  const tickets = (error ? [] : (data as unknown as TicketRow[])) ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl italic text-ink">My support tickets</h1>
        <Link
          href="/support"
          className="rounded bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-emerald-dark"
        >
          New message
        </Link>
      </div>

      {error ? (
        <div role="alert" className="mt-8 rounded border border-danger/20 bg-red-50 p-6 text-sm text-danger">We couldn&apos;t load your support messages right now. Please refresh or contact support from the public support page.</div>
      ) : tickets.length === 0 ? (
        <div className="mt-8 rounded border border-line bg-white/50 p-8 text-center">
          <p className="text-sm text-ink-soft">You haven&apos;t contacted support yet.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {tickets.map((ticket) => (
            <div id={`ticket-${ticket.id}`} key={ticket.id} className="scroll-mt-24 rounded border border-line bg-white/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wide text-ink-soft">
                  {formatDate(ticket.created_at)}
                  {ticket.order ? ` · Order ${ticket.order.order_number}` : ''}
                </span>
                <span className="rounded-full border border-line px-3 py-1 text-xs font-medium text-ink">
                  {STATUS_LABEL[ticket.status]}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {(ticket.support_messages?.length ? ticket.support_messages : []).map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.sender_type === 'admin'
                        ? 'rounded border border-line bg-paper-dim/50 p-4'
                        : 'rounded bg-white/60 p-4'
                    }
                  >
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">
                      {m.sender_type === 'admin' ? 'Our reply' : 'You'} · {formatDate(m.created_at)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{m.message}</p>
                  </div>
                ))}
                {!ticket.support_messages?.length && <p className="text-sm text-ink">{ticket.message}</p>}
              </div>

              {ticket.status !== 'closed' && <SupportReplyForm ticketId={ticket.id} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
