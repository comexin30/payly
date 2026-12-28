import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import { SupportReplyForm } from '@/components/SupportReplyForm';
import { getServerLocale } from '@/lib/i18n/server';
import { translateSupportStatus } from '@/lib/i18n/messages';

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

export default async function AccountSupportPage() {
  const [supabase, locale] = await Promise.all([createClient(), getServerLocale()]);
  const isAr = locale === 'ar';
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
        <h1 className="font-display text-2xl font-semibold text-ink">
          {isAr ? 'تذاكر الدعم بتاعتي' : 'My support tickets'}
        </h1>
        <Link href="/support" className="btn-primary px-4 py-2 text-sm">
          {isAr ? 'رسالة جديدة' : 'New message'}
        </Link>
      </div>

      {error ? (
        <div role="alert" className="mt-8 rounded-xl border border-danger/30 bg-danger-bg p-6 text-sm text-danger">
          {isAr
            ? 'مقدرناش نحمّل رسايل الدعم دلوقتي. حدّث الصفحة أو كلمنا من صفحة الدعم.'
            : "We couldn't load your support messages right now. Please refresh or contact support from the public support page."}
        </div>
      ) : tickets.length === 0 ? (
        <div className="card mt-8 p-8 text-center">
          <p className="text-sm text-ink-soft">
            {isAr ? 'لسه متواصلتش مع الدعم.' : "You haven't contacted support yet."}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {tickets.map((ticket) => (
            <div id={`ticket-${ticket.id}`} key={ticket.id} className="card scroll-mt-24 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-ink-muted tabular">
                  {formatDate(ticket.created_at, locale)}
                  {ticket.order ? ` · ${isAr ? `طلب ${ticket.order.order_number}` : `Order ${ticket.order.order_number}`}` : ''}
                </span>
                <span className="rounded-md border border-line bg-recessed px-2.5 py-0.5 text-xs font-medium text-ink">
                  {translateSupportStatus(ticket.status, locale)}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {(ticket.support_messages?.length ? ticket.support_messages : []).map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.sender_type === 'admin'
                        ? 'rounded-lg border border-accent/20 bg-accent-pale/60 p-4'
                        : 'rounded-lg border border-line bg-recessed/70 p-4'
                    }
                  >
                    <p className="text-xs font-medium text-ink-soft">
                      {m.sender_type === 'admin' ? (isAr ? 'ردنا' : 'Our reply') : (isAr ? 'أنت' : 'You')} · {formatDate(m.created_at, locale)}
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
