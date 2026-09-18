import { EmailProvider } from './email/provider';
import { createResendProvider } from './email/resend';
import { getSiteUrl } from './siteUrl';

export type NotificationEvent =
  | { type: 'order_created'; to: string; orderNumber: string; trackingToken?: string }
  | { type: 'payment_submitted'; to: string; orderNumber: string }
  | { type: 'payment_confirmed'; to: string; orderNumber: string }
  | { type: 'payment_rejected'; to: string; orderNumber: string; reason?: string; trackingToken?: string }
  | { type: 'order_processing'; to: string; orderNumber: string }
  | { type: 'order_fulfilled'; to: string; orderNumber: string; trackingToken?: string }
  | { type: 'order_completed'; to: string; orderNumber: string }
  | { type: 'order_cancelled'; to: string; orderNumber: string }
  | { type: 'order_refunded'; to: string; orderNumber: string }
  | { type: 'admin_new_order'; to: string; orderNumber: string }
  | { type: 'admin_payment_submitted'; to: string; orderNumber: string }
  | { type: 'admin_support_ticket'; to: string; orderNumber: string }
  | { type: 'support_response'; to: string; message: string; ticketId?: string }
  | { type: 'abandoned_payment_reminder'; to: string; orderNumber: string; trackingToken?: string; stage: '15m' | '2h' | 'final' };


const SUBJECTS: Record<NotificationEvent['type'], string> = {
  order_created: 'We received your order',
  payment_submitted: 'Your payment was submitted for verification',
  payment_confirmed: 'Your payment has been confirmed',
  payment_rejected: "We couldn't verify your payment",
  order_processing: 'Your order is being processed',
  order_fulfilled: 'Your order has been fulfilled',
  order_completed: 'Your order is complete',
  order_cancelled: 'Your order was cancelled',
  order_refunded: 'Your order was refunded',
  admin_new_order: 'New order received',
  admin_payment_submitted: 'New payment submitted for verification',
  admin_support_ticket: 'New support ticket',
  support_response: 'A reply to your support message',
  abandoned_payment_reminder: 'Your unpaid Payly order is still waiting',
};

const SITE_URL = getSiteUrl();
const BRAND = 'Payly';

function orderNumberOf(event: NotificationEvent): string | null {
  return 'orderNumber' in event ? event.orderNumber : null;
}

function bodyText(event: NotificationEvent): string {
  switch (event.type) {
    case 'order_created': {
      const link = event.trackingToken ? `${SITE_URL}/orders/track/${event.trackingToken}` : `${SITE_URL}/orders`;
      return `We received your order ${event.orderNumber}. Follow the payment instructions to complete it.\n\nTrack your order any time: ${link}`;
    }
    case 'payment_submitted':
      return `We received your payment details for order ${event.orderNumber}. An admin will verify it shortly — you'll get another email once that's done.`;
    case 'payment_confirmed':
      return `Your payment for order ${event.orderNumber} has been verified and confirmed. We're now processing your order.`;
    case 'payment_rejected': {
      const link = event.trackingToken ? `${SITE_URL}/orders/track/${event.trackingToken}` : `${SITE_URL}/orders`;
      return `We couldn't verify the payment for order ${event.orderNumber}.${event.reason ? ` Reason: ${event.reason}` : ''} Please submit a corrected payment reference/screenshot from your order status page.

Continue payment: ${link}`;
    }
    case 'order_processing':
      return `Order ${event.orderNumber} is now being processed.`;
    case 'order_fulfilled': {
      const link = event.trackingToken ? `${SITE_URL}/orders/track/${event.trackingToken}` : `${SITE_URL}/orders`;
      return `Order ${event.orderNumber} has been fulfilled. Please check your subscription access and delivery details.

View delivery details: ${link}`;
    }
    case 'order_completed':
      return `Order ${event.orderNumber} is complete. Thanks for using ${BRAND}!`;
    case 'order_cancelled':
      return `Order ${event.orderNumber} has been cancelled.`;
    case 'order_refunded':
      return `Order ${event.orderNumber} has been refunded.`;
    case 'admin_new_order':
      return `A new order ${event.orderNumber} was placed and is awaiting payment.`;
    case 'admin_payment_submitted':
      return `A payment was submitted for order ${event.orderNumber} and is awaiting verification.`;
    case 'admin_support_ticket':
      return `A new support ticket was submitted (order reference: ${event.orderNumber}).`;
    case 'support_response': {
      const link = event.ticketId ? `${SITE_URL}/account/dashboard/support#ticket-${event.ticketId}` : `${SITE_URL}/account/dashboard/support`;
      return `${event.message}\n\nOpen your support thread: ${link}`;
    }
    case 'abandoned_payment_reminder': {
      const link = event.trackingToken ? `${SITE_URL}/orders/track/${event.trackingToken}` : `${SITE_URL}/orders`;
      const timing = event.stage === 'final' ? 'This is the final reminder before the unpaid order is automatically cancelled.' : 'Your order is still waiting for your manual InstaPay/Telda payment.';
      return `${timing} If you still want order ${event.orderNumber}, complete the EGP transfer and submit the payment reference.\n\nContinue or track the order: ${link}`;
    }
  }
}

function renderHtml(subject: string, body: string): string {
  const paragraphs = body
    .split('\n\n')
    .map((p) => `<p style="margin:0 0 16px;white-space:pre-wrap;">${escapeHtml(p)}</p>`)
    .join('');
  return `<!doctype html>
<html>
  <body style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:520px;margin:0 auto;padding:24px;">
    <p style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#6b7280;margin:0 0 8px;">${BRAND}</p>
    <h1 style="font-size:18px;margin:0 0 20px;">${escapeHtml(subject)}</h1>
    ${paragraphs}
    <p style="font-size:12px;color:#6b7280;margin-top:32px;">App subscriptions · Manual InstaPay/Telda payment in EGP.</p>
  </body>
</html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

let cachedProvider: EmailProvider | null | undefined;

/** Resolves the configured provider once per process, from env vars. */
function getProvider(): EmailProvider | null {
  if (cachedProvider !== undefined) return cachedProvider;

  const providerName = process.env.EMAIL_PROVIDER ?? 'resend';
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (providerName === 'resend' && apiKey && from) {
    cachedProvider = createResendProvider(apiKey, from);
  } else {
    cachedProvider = null;
  }
  return cachedProvider;
}

/**
 * Sends a transactional email for the given event. If no provider is
 * configured (missing RESEND_API_KEY/EMAIL_FROM), this logs clearly that
 * email delivery is DISABLED and does not claim to have sent anything —
 * callers must not treat a resolved promise here as proof an email was
 * delivered; check logs/provider dashboard for that.
 */
export async function notify(event: NotificationEvent): Promise<boolean> {
  const orderNumber = orderNumberOf(event);
  const subject = orderNumber ? `${SUBJECTS[event.type]} — ${orderNumber}` : SUBJECTS[event.type];
  const text = bodyText(event);
  const html = renderHtml(subject, text);

  const provider = getProvider();
  if (!provider) {
    console.warn(
      `[notify] EMAIL DELIVERY DISABLED (no RESEND_API_KEY/EMAIL_FROM configured) — would have emailed ${event.to}: "${subject}"`
    );
    return false;
  }

  try {
    await provider.send({ to: event.to, subject, html, text });
    return true;
  } catch (err) {
    // Notification failures must never break the underlying order/payment
    // flow. Callers await the attempt so serverless runtimes cannot terminate
    // it after the response, while this helper converts provider failures to
    // a logged false result rather than throwing.
    console.error(`[notify] failed to send via ${provider.name}:`, err);
    return false;
  }
}
