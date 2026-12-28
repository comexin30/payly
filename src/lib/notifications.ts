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

function cleanEnv(value: string | undefined): string {
  if (!value) return '';
  let trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function resolveReplyTo(): string {
  const configured =
    cleanEnv(process.env.EMAIL_REPLY_TO) ||
    cleanEnv(process.env.SUPPORT_EMAIL);
  if (configured) return configured;

  const from =
    cleanEnv(process.env.EMAIL_FROM) ||
    cleanEnv(process.env.FROM_EMAIL) ||
    cleanEnv(process.env.RESEND_FROM) ||
    cleanEnv(process.env.RESEND_FROM_EMAIL) ||
    'Payly <orders@paylyegp.store>';
  const match = from.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (match && !/paylyegp\.store$/i.test(match[0])) {
    return match[0];
  }
  return 'support@paylyegp.store';
}

/** Resolves the configured provider directly from runtime env vars (no stale null cache). */
function resolveEmailProvider():
  | { provider: EmailProvider; error?: undefined }
  | { provider: null; error: string } {
  const providerName = cleanEnv(process.env.EMAIL_PROVIDER).toLowerCase() || 'resend';
  const apiKey = cleanEnv(process.env.RESEND_API_KEY);
  const from =
    cleanEnv(process.env.EMAIL_FROM) ||
    cleanEnv(process.env.FROM_EMAIL) ||
    cleanEnv(process.env.RESEND_FROM) ||
    cleanEnv(process.env.RESEND_FROM_EMAIL) ||
    'Payly <orders@paylyegp.store>';

  if (providerName !== 'resend') {
    return {
      provider: null,
      error: `Unsupported EMAIL_PROVIDER="${providerName}" (set EMAIL_PROVIDER=resend or remove it).`,
    };
  }

  if (!apiKey || !from) {
    const missing: string[] = [];
    if (!apiKey) missing.push('RESEND_API_KEY');
    if (!from) missing.push('EMAIL_FROM (or FROM_EMAIL)');
    const runtimeEnv = process.env.VERCEL_ENV || process.env.NODE_ENV || 'unknown';
    return {
      provider: null,
      error: `Missing or empty in ${runtimeEnv}: ${missing.join(', ')}. Check Vercel → Settings → Environment Variables (ensure the existing key has a non-empty value for this environment) and redeploy.`,
    };
  }

  return { provider: createResendProvider(apiKey, from) };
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

  const resolved = resolveEmailProvider();
  if (!resolved.provider) {
    console.warn(`[notify] EMAIL DELIVERY DISABLED (${resolved.error}) — would have emailed ${event.to}: "${subject}"`);
    return false;
  }

  try {
    await resolved.provider.send({ to: event.to, subject, html, text, replyTo: resolveReplyTo() });
    return true;
  } catch (err) {
    // Notification failures must never break the underlying order/payment
    // flow. Callers await the attempt so serverless runtimes cannot terminate
    // it after the response, while this helper converts provider failures to
    // a logged false result rather than throwing.
    console.error(`[notify] failed to send via ${resolved.provider.name}:`, err);
    return false;
  }
}

export async function sendProductRequestAddedEmail({
  to,
  productName,
  couponCode,
}: {
  to: string;
  productName: string;
  couponCode: string;
}): Promise<{ sent: boolean; reason?: 'not_configured' | 'send_failed'; error?: string }> {
  const resolved = resolveEmailProvider();
  const subject = `Your requested item is now live on Payly (${productName})`;
  const storeUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://paylyegp.store').replace(/\/+$/, '');

  const text = [
    'Hi there,',
    '',
    `Thanks for suggesting "${productName}" on Payly — good news, it's now live in our store!`,
    '',
    `As a thank-you, here is your personal 15% off coupon code: ${couponCode}`,
    `This coupon is valid for one-time use on your email address (${to}).`,
    '',
    `Visit Payly: ${storeUrl}`,
    '',
    '—',
    `شكراً لاقتراحك "${productName}" على Payly — دلوقتي المنتج بقى متاح في المتجر!`,
    `كهدية شكر ليك، ده كود خصم 15% خاص بيك: ${couponCode} (صالح للاستخدام مرة واحدة فقط على إيميلك).`,
    `تصفح المتجر: ${storeUrl}`,
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#090A0D;font-family:Arial,Helvetica,sans-serif;color:#F3EFE6;">
    <div style="max-width:540px;margin:0 auto;background:#111318;border:1px solid rgba(212,175,106,0.28);border-radius:16px;overflow:hidden;">
      <div style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);background:#050608;">
        <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#D4AF6A;font-weight:700;">Payly</p>
        <h1 style="margin:10px 0 0;font-size:22px;line-height:1.3;color:#F3EFE6;">Your requested item is now live!</h1>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#D7D2C7;">
          Thank you for suggesting <strong style="color:#F3EFE6;">${escapeHtml(productName)}</strong> on Payly. We've just added it to our digital marketplace!
        </p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#D7D2C7;">
          As a thank-you, here is your exclusive <strong style="color:#D4AF6A;">15% off</strong> coupon code — valid for <strong style="color:#F3EFE6;">one-time use</strong> on your account/email (${escapeHtml(to)}):
        </p>
        <div style="margin:0 0 22px;padding:18px;text-align:center;background:#181B22;border:1px dashed #D4AF6A;border-radius:12px;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#B8B2A6;">Your 15% off coupon</p>
          <p style="margin:0;font-size:26px;font-weight:700;letter-spacing:0.12em;color:#D4AF6A;">${escapeHtml(couponCode)}</p>
        </div>
        <div style="text-align:center;margin:0 0 26px;">
          <a href="${escapeHtml(storeUrl)}" style="display:inline-block;background:#D4AF6A;color:#0B0C0E;text-decoration:none;font-weight:700;font-size:14px;padding:12px 26px;border-radius:10px;">
            Visit Payly Store
          </a>
        </div>
        <div dir="rtl" style="margin-top:20px;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);text-align:right;font-size:13px;line-height:1.7;color:#B8B2A6;">
          <p style="margin:0 0 6px;color:#F3EFE6;font-weight:700;">شكراً لاقتراحك!</p>
          <p style="margin:0;">
            المنتج اللي اقترحته (<strong style="color:#F3EFE6;">${escapeHtml(productName)}</strong>) بقى متاح دلوقتي على Payly. استخدم كود الخصم <strong style="color:#D4AF6A;">${escapeHtml(couponCode)}</strong> لخصم <strong style="color:#D4AF6A;">15%</strong> لمرة واحدة فقط على إيميلك.
          </p>
        </div>
      </div>
      <div style="padding:16px 28px;border-top:1px solid rgba(255,255,255,0.06);background:#0B0C0E;font-size:11px;color:#8E8A82;text-align:center;">
        Digital subscriptions, accounts &amp; in-game top-ups · Local EGP payments via InstaPay &amp; Telda
      </div>
    </div>
  </body>
</html>`;

  if (!resolved.provider) {
    console.warn(`[notify] EMAIL DELIVERY DISABLED (${resolved.error}) — would have emailed ${to}: "${subject}" (${couponCode})`);
    return {
      sent: false,
      reason: 'not_configured',
      error: resolved.error,
    };
  }

  try {
    await resolved.provider.send({ to, subject, html, text, replyTo: resolveReplyTo() });
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[notify] failed to send product request added email via ${resolved.provider.name}:`, message);
    return { sent: false, reason: 'send_failed', error: message };
  }
}
