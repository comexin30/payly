import { SiteSettings } from './types';
import { createAdminClient } from './supabase/admin';

/**
 * Defaults used only if the `settings` table has no row yet (e.g. right
 * after running the schema, before anyone has visited /admin/dashboard/settings).
 * Once the admin saves settings once, the DB row is always the source of truth.
 */
export const DEFAULT_SETTINGS: SiteSettings = {
  brand_name: 'Payly',
  tagline: 'Digital subscriptions, accounts & in-game top-ups — settled locally in EGP.',
  logo_url: null,
  currency: 'EGP',
  instapay_username: '',
  instapay_link: '',
  telda_username: '',
  instapay_enabled: false,
  telda_enabled: false,
  support_email: '',
  support_whatsapp: '',
  default_fulfillment_time: '10–30 minutes after payment verification',
  abandoned_order_reminders_enabled: true,
  abandoned_order_cancel_hours: 24,
  legal_version: '2026-09-15',
  terms: `Terms of Service

1. About Payly
Payly is an independent digital marketplace providing manual fulfillment of app subscriptions, digital accounts, in-game top-ups, and gift cards priced and paid in Egyptian pounds (EGP). Payly is not affiliated with, endorsed by, or an official reseller of any third-party brand unless a product page expressly states otherwise. All trademarks belong to their respective owners.

2. Orders and payment
All prices are displayed in EGP. Checkout supports manual payment by InstaPay or Telda only. Payly does not process card payments and does not automatically confirm payment. After sending the exact order amount, you must submit the transaction/reference ID and, if requested, proof of payment. An order is not considered paid until Payly manually verifies the payment.

3. Fulfillment
Fulfillment begins after payment verification. The estimated fulfillment time shown on the product page is an estimate, not a guaranteed deadline. You are responsible for providing accurate contact and account information and for following any activation instructions supplied with the order.

4. Third-party digital products
Third-party services, accounts, games, and gift cards are governed by their own terms, eligibility rules, regional restrictions, account rules, and availability. Payly may refuse or cancel an order if fulfillment would violate a provider's rules, the requested product is unavailable, or the order cannot be fulfilled safely. Where money has already been verified and the order cannot be fulfilled, the refund policy applies.

5. Acceptable use
You may not use Payly for fraud, unauthorized account access, chargeback abuse, resale that violates a provider's terms, or any unlawful purpose. Payly may suspend support or cancel an order where abuse or fraud is reasonably suspected.

6. Order information
You are responsible for checking the product, option, duration, quantity, account email, player ID, WhatsApp number, and payment recipient before sending money. Contact support promptly if you notice an error.

7. Liability
To the maximum extent permitted by applicable law, Payly is not responsible for outages, feature changes, account actions, price changes, or service discontinuations controlled by third-party providers. Nothing in these terms limits rights that cannot legally be excluded.

8. Changes and support
These terms may be updated as the marketplace evolves. The version shown on this page applies when you place your order. Questions or disputes should be submitted through the Payly support page or live chat.`,
  refund_policy: `Refund Policy

1. Before fulfillment
If your payment has been verified but Payly has not yet fulfilled the order, you may request cancellation. Requests are reviewed case by case, and a refund may be approved where fulfillment has not started or cannot be completed.

2. After fulfillment
Digital subscriptions, accounts, top-ups, activation codes, invite links, and other digital fulfillment are generally non-refundable once delivered or activated because the digital benefit has already been provided. This does not remove any mandatory rights you may have under applicable law.

3. Failed or unavailable fulfillment
If Payly cannot provide the digital product you ordered after verifying your payment, Payly will either offer an agreed replacement or issue a refund of the amount actually paid for that order.

4. Incorrect customer information
A refund may be refused where fulfillment failed because the customer supplied an incorrect account, player ID, email, phone number, or other information and the order was already delivered or activated using that information.

5. Third-party account actions
Refunds are not normally available for later suspension, cancellation, restriction, or feature changes imposed by the third-party provider where Payly successfully delivered the purchased item and the issue was not caused by Payly's fulfillment.

6. How to request a refund
Contact Payly support with your order number and the reason for the request. Approved refunds are returned manually using an agreed method. Payly never represents a refund as completed until it has actually been sent.

7. Timing
Refund handling time depends on the payment method and the information needed to verify the request. Payly will provide a status update through the order/support channel.`,
  privacy_policy: `Privacy Policy

1. Information we collect
Payly collects the information needed to create, verify, fulfill, and support an order, including your name, email address, WhatsApp number, order details, payment method, transaction/reference ID, and any payment screenshot you choose or are asked to upload. If you create an account, authentication information is handled by our authentication provider.

2. How we use information
We use this information to process orders, manually verify InstaPay/Telda payments, deliver digital products, provide live chat and support, prevent fraud and abuse, send transactional updates, maintain order records, and understand aggregate storefront performance.

3. Payment screenshots
Payment screenshots are stored privately and are available only to authorized administrators through short-lived access links. Do not upload unrelated personal information. Payly does not need your banking password, card PIN, OTP, or account password to verify an InstaPay/Telda transfer.

4. Service providers
Payly may use infrastructure, authentication, database/storage, email, hosting, and analytics providers to operate the site. They process data only as needed to provide those services and according to their own contractual and privacy obligations.

5. Retention
Order, payment-verification, chat, support, and audit records may be retained for as long as reasonably necessary for fulfillment, accounting, fraud prevention, dispute handling, and legal obligations. Unneeded uploaded files may be deleted earlier.

6. Security
Payly uses access controls, private storage for payment evidence, server-side validation, rate limits, and audit history to reduce unauthorized access. No internet service can guarantee absolute security.

7. Your choices
You may contact support to ask about your personal information or request correction or deletion where applicable. Some records may need to be retained for legitimate business, dispute, security, or legal reasons.

8. Contact
Privacy questions can be submitted through the Payly support page, live chat, or the support contact shown on the site.`,
};

/**
 * No caching here on purpose. This used to be a process-local in-memory
 * cache with a 30s TTL, which is actively wrong in a serverless/multi-
 * instance deployment: an admin's settings change (e.g. disabling a
 * payment method, or fixing a wrong InstaPay handle) could stay stale on
 * *other* warm instances for up to 30s after being saved, with no way to
 * force-invalidate them from the instance that made the change. For an
 * app this size, a direct DB read per request is fast enough (single row,
 * primary key lookup) that the correctness cost of a stale cache isn't
 * worth it. If this ever needs to scale further, use Next.js's built-in
 * `unstable_cache`/`revalidateTag` (which invalidates across instances)
 * rather than reintroducing a process-local cache.
 */
export async function getSettings(): Promise<SiteSettings> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
    if (error || !data) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...data };
  } catch {
    // Supabase env vars not configured yet (e.g. during initial local setup).
    return DEFAULT_SETTINGS;
  }
}

export function invalidateSettingsCache() {
  // No-op now that getSettings() reads straight through to the DB (see
  // comment above). Kept as a function so existing call sites don't need
  // to change; safe to remove entirely in a future cleanup pass.
}
