'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { whatsappHref } from '@/lib/whatsapp';
import {
  CUSTOMER_ACCOUNT_TYPE_LABEL,
  Fulfillment,
  FULFILLMENT_METHOD_LABEL,
  FulfillmentMethod,
  Order,
  OrderStatus,
  ORDER_STATUS_LABEL,
  Payment,
  RefundRecord,
} from '@/lib/types';

const FULFILLMENT_METHODS = Object.keys(FULFILLMENT_METHOD_LABEL) as FulfillmentMethod[];

// Computes all valid forward statuses selectable directly from the row's
// status dropdown. Every transition is still executed step-by-step through
// the dedicated atomic server endpoints (verify payment, status change,
// fulfillment) so audit history and customer emails stay consistent.
function getSelectableStatuses(currentStatus: OrderStatus, hasPendingPayment: boolean): OrderStatus[] {
  switch (currentStatus) {
    case 'pending_payment':
      return ['pending_payment', 'cancelled'];
    case 'payment_verification':
      return hasPendingPayment
        ? ['payment_verification', 'payment_confirmed', 'processing', 'fulfilled', 'completed']
        : ['payment_verification'];
    case 'payment_confirmed':
      return ['payment_confirmed', 'processing', 'fulfilled', 'completed'];
    case 'processing':
      return ['processing', 'fulfilled', 'completed'];
    case 'fulfilled':
      return ['fulfilled', 'completed'];
    default:
      return [currentStatus];
  }
}

export function OrderRow({
  order,
}: {
  order: Order & { payments: Payment[]; fulfillments?: Fulfillment[]; refunds?: RefundRecord[] };
}) {
  const router = useRouter();
  // Most recent payment submission, if any.
  const payment = [...(order.payments ?? [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )[0];

  const [status, setStatus] = useState(order.status);
  const [paymentStatus, setPaymentStatus] = useState<Payment['verification_status'] | null>(
    payment?.verification_status ?? null
  );
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [refunding, setRefunding] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<'instapay' | 'telda' | 'other'>(order.payment_method ?? 'other');
  const [refundReference, setRefundReference] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const existingFulfillment = order.fulfillments?.[0] ?? null;
  const [fMethod, setFMethod] = useState<FulfillmentMethod | ''>(existingFulfillment?.method ?? '');
  const [fDelivery, setFDelivery] = useState(existingFulfillment?.delivery_details ?? '');
  const [fInstructions, setFInstructions] = useState(existingFulfillment?.customer_instructions ?? '');
  const [fAdminNotes, setFAdminNotes] = useState(existingFulfillment?.admin_notes ?? '');
  const [fSaving, setFSaving] = useState(false);
  const [fError, setFError] = useState<string | null>(null);

  const showFulfillmentPanel = ['processing', 'fulfilled', 'completed'].includes(status);

  async function saveFulfillment(markFulfilled: boolean) {
    setFSaving(true);
    setFError(null);
    const res = await fetch(`/api/admin/orders/${order.id}/fulfillment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: fMethod || null,
        delivery_details: fDelivery || null,
        customer_instructions: fInstructions || null,
        admin_notes: fAdminNotes || null,
        mark_fulfilled: markFulfilled,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setFSaving(false);
    if (res.ok) {
      if (markFulfilled) setStatus('fulfilled');
      router.refresh();
    } else {
      setFError(data.error ?? 'Could not save fulfillment details.');
    }
  }

  async function handleStatusChange(target: OrderStatus) {
    if (target === status) return;
    setSaving(true);
    setError(null);
    setToast(null);

    try {
      let current: OrderStatus = status;

      if (current === 'pending_payment' && target === 'cancelled') {
        const res = await fetch(`/api/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'cancelled' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? 'Could not cancel order.');
          router.refresh();
          return;
        }
        current = 'cancelled';
        setStatus('cancelled');
      }

      if (
        current === 'payment_verification' &&
        ['payment_confirmed', 'processing', 'fulfilled', 'completed'].includes(target)
      ) {
        if (!payment) {
          setError('No pending payment submission found to verify.');
          return;
        }
        const res = await fetch(`/api/admin/payments/${payment.id}/verify`, { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? 'Could not verify payment.');
          router.refresh();
          return;
        }
        current = 'payment_confirmed';
        setStatus('payment_confirmed');
        setPaymentStatus('verified');
      }

      if (
        current === 'payment_confirmed' &&
        ['processing', 'fulfilled', 'completed'].includes(target)
      ) {
        const res = await fetch(`/api/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'processing' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? 'Could not move order to processing.');
          router.refresh();
          return;
        }
        current = 'processing';
        setStatus('processing');
      }

      if (
        current === 'processing' &&
        ['fulfilled', 'completed'].includes(target)
      ) {
        const res = await fetch(`/api/admin/orders/${order.id}/fulfillment`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            method: fMethod || null,
            delivery_details: fDelivery || null,
            customer_instructions: fInstructions || null,
            admin_notes: fAdminNotes || null,
            mark_fulfilled: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? 'Could not mark order as fulfilled.');
          router.refresh();
          return;
        }
        current = 'fulfilled';
        setStatus('fulfilled');
      }

      if (current === 'fulfilled' && target === 'completed') {
        const res = await fetch(`/api/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'completed' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? 'Could not mark order as completed.');
          router.refresh();
          return;
        }
        setStatus('completed');
      }

      router.refresh();
    } catch {
      setError('Network error while updating order status.');
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function confirmRefund() {
    if (refundReason.trim().length < 3 || refundReference.trim().length < 3) {
      setError('Enter the manual refund reference and a reason (at least 3 characters each).');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${order.id}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: refundReason.trim(), method: refundMethod, reference: refundReference.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not record the refund.');
      return;
    }
    setStatus('refunded');
    setRefunding(false);
    setRefundReason('');
    setRefundReference('');
    router.refresh();
  }

  async function verifyPayment() {
    if (!payment) return;
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/payments/${payment.id}/verify`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      setStatus('payment_confirmed');
      setPaymentStatus('verified');
      router.refresh();
    } else setError(data.error ?? 'Could not verify payment.');
  }

  async function rejectPayment() {
    if (!payment || rejectReason.trim().length < 3) {
      setError('Enter a rejection reason (at least 3 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/payments/${payment.id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rejection_reason: rejectReason.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      setStatus('pending_payment');
      setPaymentStatus('rejected');
      setRejecting(false);
      setRejectReason('');
      router.refresh();
    } else {
      setError(data.error ?? 'Could not reject payment.');
    }
  }

  async function loadScreenshot() {
    if (!payment) return;
    setError(null);
    const res = await fetch(`/api/admin/payments/${payment.id}/screenshot`);
    const data = await res.json().catch(() => ({}));
    if (res.ok) setScreenshotUrl(data.url);
    else setError(data.error ?? 'No screenshot available.');
  }

  async function confirmDeleteOrder() {
    setDeleting(true);
    setToast(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error ?? 'Could not delete order.';
        setError(msg);
        setToast({ kind: 'err', text: msg });
        setConfirmDeleteOpen(false);
        setDeleting(false);
        return;
      }
      setConfirmDeleteOpen(false);
      setDeleted(true);
      setToast({ kind: 'ok', text: `Order ${order.order_number} permanently deleted.` });
      router.refresh();
    } catch {
      setToast({ kind: 'err', text: 'Network error while deleting order.' });
      setConfirmDeleteOpen(false);
      setDeleting(false);
    }
  }

  const hasPendingPayment = Boolean(payment && paymentStatus === 'pending');
  const nextOptions = getSelectableStatuses(status, hasPendingPayment);

  if (deleted) {
    return toast ? (
      <tr className="block md:table-row">
        <td colSpan={6} className="block px-4 py-2 text-xs text-accent-bright md:table-cell">
          {toast.text}
        </td>
      </tr>
    ) : null;
  }

  return (
    <>
      <tr className="block p-3 hover:bg-paper-dim/60 md:table-row md:p-0">
        <td className="flex justify-between gap-3 px-1 py-1.5 text-ink md:table-cell md:px-4 md:py-3">
          <span className="text-xs text-ink-soft md:hidden">Order</span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={`order-details-${order.id}`}
            className="rounded font-semibold text-accent tabular hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            {order.order_number} <span aria-hidden="true">{open ? '−' : '+'}</span>
          </button>
        </td>
        <td className="flex justify-between gap-3 px-1 py-1.5 text-ink-soft md:table-cell md:px-4 md:py-3"><span className="text-xs text-ink-soft md:hidden">Customer</span><span>{order.customer_name}</span></td>
        <td className="flex justify-between gap-3 px-1 py-1.5 text-ink-soft md:table-cell md:px-4 md:py-3"><span className="text-xs text-ink-soft md:hidden">Product</span><span>{order.product?.name ?? '—'}{order.product_variant_name ? <span className="mt-0.5 block text-[11px] font-medium text-accent">{order.product_variant_name}</span> : null}{order.account_type ? <span className="mt-1 inline-flex rounded border border-accent/25 bg-accent-pale px-1.5 py-0.5 text-[10px] font-semibold text-accent-bright">{order.account_type === 'new' ? 'New account' : 'Existing account'}</span> : null}</span></td>
        <td className="flex justify-between gap-3 px-1 py-1.5 text-ink md:table-cell md:px-4 md:py-3"><span className="text-xs text-ink-soft md:hidden">Total</span><span>EGP {order.total_egp}</span></td>
        <td className="flex justify-between gap-3 px-1 py-1.5 text-ink-soft capitalize md:table-cell md:px-4 md:py-3"><span className="text-xs normal-case text-ink-soft md:hidden">Method</span><span>{order.payment_method ?? '—'}</span></td>
        <td className="flex items-start justify-between gap-3 px-1 py-1.5 md:table-cell md:px-4 md:py-3"><span className="pt-1 text-xs text-ink-soft md:hidden">Status</span><div className="flex min-w-0 flex-wrap items-center gap-2">
          <select
            value={status}
            disabled={saving}
            onChange={(e) => handleStatusChange(e.target.value as OrderStatus)}
            className="rounded-lg border border-line bg-recessed px-2 py-1 text-xs text-ink disabled:opacity-60"
          >
            {nextOptions.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          {status === 'payment_verification' && hasPendingPayment && (
            <button
              type="button"
              disabled={saving}
              onClick={verifyPayment}
              title="Approve & verify this payment"
              className="shrink-0 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent transition hover:opacity-90 disabled:opacity-60"
            >
              {saving ? '…' : 'Verify'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            title={`Delete order ${order.order_number}`}
            aria-label={`Delete order ${order.order_number}`}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-danger/35 text-danger transition hover:bg-danger-bg"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
          </button>
         </div>
        </td>
      </tr>
      {error && !open && (
        <tr className="block md:table-row">
          <td colSpan={6} role="alert" className="block bg-danger-bg px-4 py-2 text-xs text-danger md:table-cell">
            {error}
          </td>
        </tr>
      )}
      {open && (
        <tr className="block md:table-row">
          <td id={`order-details-${order.id}`} colSpan={6} className="block bg-paper-dim/40 px-4 py-4 md:table-cell">
            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-ink-soft">Customer</p>
                <p className="break-all text-ink">{order.customer_email} · {order.customer_whatsapp}</p>
                {order.account_type && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent-pale px-2.5 py-1 text-xs font-semibold text-accent-bright">
                    Account type: {CUSTOMER_ACCOUNT_TYPE_LABEL[order.account_type]}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, this is Payly regarding order ${order.order_number}.`) && (
                    <a href={whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, this is Payly regarding order ${order.order_number}.`) ?? '#'} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-elevated">WhatsApp customer</a>
                  )}
                  {paymentStatus === 'verified' && whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, your payment for ${order.order_number} has been verified. We are preparing your subscription now.`) && (
                    <a href={whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, your payment for ${order.order_number} has been verified. We are preparing your subscription now.`) ?? '#'} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-elevated">Send verified update</a>
                  )}
                  {['fulfilled','completed'].includes(status) && whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, your Payly order ${order.order_number} has been fulfilled. You can view the delivery details in your Payly account/order tracking page.`) && (
                    <a href={whatsappHref(order.customer_whatsapp, `Hi ${order.customer_name}, your Payly order ${order.order_number} has been fulfilled. You can view the delivery details in your Payly account/order tracking page.`) ?? '#'} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-elevated">Send fulfilled update</a>
                  )}
                  <button type="button" onClick={() => navigator.clipboard.writeText(order.customer_email)} className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-soft hover:bg-elevated hover:text-ink">Copy email</button>
                  <button type="button" onClick={() => navigator.clipboard.writeText(order.customer_whatsapp)} className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-soft hover:bg-elevated hover:text-ink">Copy WhatsApp</button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 px-2.5 py-1 text-xs font-semibold text-danger transition hover:bg-danger-bg"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="M19 6l-1 14H6L5 6" />
                    </svg>
                    Delete Order
                  </button>
                </div>
              </div>

              {payment ? (
                <div>
                  <p className="text-ink-soft">
                    Payment reference{' '}
                    <span className="ml-1 rounded bg-paper-dim px-1.5 py-0.5 text-xs capitalize text-ink-soft">
                      {paymentStatus ?? payment.verification_status}
                    </span>
                  </p>
                  <p className="text-ink">
                    {payment.transaction_reference} — submitted EGP {payment.submitted_amount_egp} (expected EGP{' '}
                    {payment.expected_amount_egp})
                  </p>
                  {payment.rejection_reason && (
                    <p className="mt-1 text-xs text-danger">Rejected: {payment.rejection_reason}</p>
                  )}

                  {payment.screenshot_path && (
                    <button
                      onClick={loadScreenshot}
                      className="mt-1 inline-block text-emerald-dark hover:underline"
                      type="button"
                    >
                      View screenshot (link expires in 5 min)
                    </button>
                  )}
                  {screenshotUrl && (
                    <a
                      href={screenshotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-block text-emerald-dark underline"
                    >
                      Open
                    </a>
                  )}

                  {paymentStatus === 'pending' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={verifyPayment}
                        className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-60"
                      >
                        Verify payment
                      </button>
                      {!rejecting ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setRejecting(true)}
                          className="rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-bg disabled:opacity-60"
                        >
                          Reject payment
                        </button>
                      ) : (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Rejection reason (shown to customer)"
                            className="input flex-1 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={rejectPayment}
                            className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-60"
                          >
                            Confirm reject
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-ink-soft">No payment submitted yet.</p>
              )}

              {error && <p role="alert" className="text-xs text-danger sm:col-span-2">{error}</p>}

              {['payment_confirmed', 'processing', 'fulfilled', 'completed'].includes(status) && (
                <div className="sm:col-span-2 rounded-xl border border-gold/30 bg-gold-light p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><p className="text-sm font-semibold text-ink">Manual refund</p><p className="text-xs text-ink-soft">Only use this after the money was actually sent back. Payly records the method and reference; it never refunds automatically.</p></div>
                    {!refunding && <button type="button" onClick={() => setRefunding(true)} className="rounded-lg border border-danger/40 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-bg">Record refund</button>}
                  </div>
                  {refunding && <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <label className="text-xs text-ink-soft">Method<select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as 'instapay' | 'telda' | 'other')} className="input mt-1 py-1.5 text-xs"><option value="instapay">InstaPay</option><option value="telda">Telda</option><option value="other">Other</option></select></label>
                    <label className="text-xs text-ink-soft">Refund reference<input value={refundReference} onChange={(e) => setRefundReference(e.target.value)} className="input mt-1 py-1.5 text-xs" maxLength={160} placeholder="Transfer/reference ID" /></label>
                    <label className="text-xs text-ink-soft">Reason<input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="input mt-1 py-1.5 text-xs" maxLength={1000} placeholder="Reason" /></label>
                    <div className="flex gap-2 sm:col-span-3"><button type="button" onClick={confirmRefund} disabled={saving} className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-60">Confirm refund was sent</button><button type="button" onClick={() => { setRefunding(false); setRefundReason(''); setRefundReference(''); }} className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-soft hover:bg-elevated">Cancel</button></div>
                  </div>}
                </div>
              )}

              {order.refunds?.[0] && <div className="sm:col-span-2 rounded-lg border border-line bg-surface p-3 text-xs text-ink-soft tabular">Refund recorded: <strong className="text-ink">EGP {order.refunds[0].amount_egp}</strong> via {order.refunds[0].method} · reference {order.refunds[0].reference} · {new Date(order.refunds[0].refunded_at).toLocaleString()}</div>}

              {showFulfillmentPanel && (
                <div className="sm:col-span-2 rounded-xl border border-line bg-surface p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Fulfillment</p>
                  {existingFulfillment?.fulfilled_at && (
                    <p className="mt-1 text-xs text-emerald-dark">
                      Fulfilled {new Date(existingFulfillment.fulfilled_at).toLocaleString()}
                    </p>
                  )}

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs text-ink-soft">
                      Method
                      <select
                        value={fMethod}
                        onChange={(e) => setFMethod(e.target.value as FulfillmentMethod)}
                        className="input mt-1 py-1.5 text-xs"
                      >
                        <option value="">Not set</option>
                        {FULFILLMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {FULFILLMENT_METHOD_LABEL[m]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="block text-xs text-ink-soft">
                      <label htmlFor={`delivery-${order.id}`}>Delivery details (shown to customer — invite link, activation code, etc.)</label>
                      <input
                        id={`delivery-${order.id}`}
                        value={fDelivery}
                        onChange={(e) => setFDelivery(e.target.value)}
                        className="input mt-1 py-1.5 text-xs"
                        placeholder="e.g. https://... or a code"
                      />
                      {fDelivery && <button type="button" onClick={() => navigator.clipboard.writeText(fDelivery)} className="mt-1 text-xs font-medium text-accent hover:underline">Copy delivery details</button>}
                    </div>
                  </div>

                  <label className="mt-3 block text-xs text-ink-soft">
                    Customer instructions (shown to customer)
                    <textarea
                      value={fInstructions}
                      onChange={(e) => setFInstructions(e.target.value)}
                      rows={2}
                      className="input mt-1 text-xs"
                      placeholder="e.g. Accept the household invite emailed to you within 24 hours."
                    />
                  </label>

                  <label className="mt-3 block text-xs text-ink-soft">
                    Internal admin notes (never shown to the customer — do not paste passwords here)
                    <textarea
                      value={fAdminNotes}
                      onChange={(e) => setFAdminNotes(e.target.value)}
                      rows={2}
                      className="input mt-1 text-xs"
                    />
                  </label>

                  {fError && <p role="alert" className="mt-2 text-xs text-danger">{fError}</p>}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={fSaving}
                      onClick={() => saveFulfillment(false)}
                      className="rounded border border-line px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-60"
                    >
                      Save details
                    </button>
                    {status === 'processing' && (
                      <button
                        type="button"
                        disabled={fSaving}
                        onClick={() => saveFulfillment(true)}
                        className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-60"
                      >
                        Save &amp; mark fulfilled
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}

      {toast && toast.kind === 'err' && (
        <tr className="block md:table-row">
          <td colSpan={6} className="block bg-danger-bg px-4 py-2 text-xs text-danger md:table-cell">
            {toast.text}
          </td>
        </tr>
      )}

      {confirmDeleteOpen && (
        <tr className="block md:table-row">
          <td colSpan={6} className="p-0">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`delete-order-title-${order.id}`}
              className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/80 p-4 backdrop-blur-sm"
            >
              <div className="w-full max-w-md rounded-2xl border border-line-strong bg-surface p-6 shadow-2xl">
                <h2 id={`delete-order-title-${order.id}`} className="text-base font-bold text-ink">
                  Delete order {order.order_number}?
                </h2>
                <p className="mt-2 text-sm leading-6 text-ink-soft">
                  Are you sure you want to permanently delete this order? This will remove it from analytics and cannot be undone.
                </p>
                <div className="mt-5 flex justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="btn-secondary px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={confirmDeleteOrder}
                    className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                  >
                    {deleting ? 'Deleting…' : 'Delete Order'}
                  </button>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
