# Payly

Payly is an EGP-only storefront for manually fulfilled app subscriptions.
Customers choose a subscription/plan, place an order, transfer the exact EGP
amount through **InstaPay or Telda**, submit the transfer reference (and
optionally a screenshot), and an authorized Payly admin manually verifies and
fulfills the order.

Payly intentionally has **no card gateway, no automatic payment verification,
no wallet/balance, and no EGP→USD conversion**.

## Main features

- Public subscription catalog with search, categories, sorting and product plans/variants.
- One product can have multiple plan options with independent EGP prices and descriptions.
- Manual InstaPay/Telda checkout with per-order payment-recipient snapshots.
- Guest order tracking with a high-entropy tracking token; customer email is not placed in tracking URLs.
- Signed-in customer dashboard, profile settings, password recovery, orders, support and verified-purchase reviews.
- Admin dashboard for products/plans, orders, manual payment verification/rejection, fulfillment, refunds, coupons, reviews, support, settings and analytics.
- Manual refund audit trail with method/reference/reason; paid orders are never silently converted to "cancelled".
- Coupon and referral tracking with reversal when an order is cancelled/refunded. There is no referral wallet or automatic payout.
- Private payment-screenshot storage, validated image uploads, RLS, server-side pricing, rate limiting, nonce CSP and security headers.
- Abandoned unpaid-order reminders/cancellation when email + cron are configured.
- EGP is enforced as the only site currency.

## Requirements

- Node.js 22 recommended.
- npm.
- A Supabase project.
- Optional: Resend for transactional email.
- A production host such as Vercel.

## Environment variables

Copy `.env.example` to `.env.local` and fill in the real values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Strong random value used by the abandoned-order cron endpoint
CRON_SECRET=CHANGE_ME_TO_A_LONG_RANDOM_SECRET

# Optional email delivery
EMAIL_PROVIDER=resend
RESEND_API_KEY=
EMAIL_FROM=
```

`SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it through a
`NEXT_PUBLIC_...` variable or client component.

In production, `NEXT_PUBLIC_SITE_URL` is required and must be the real public
`https://` URL. The app deliberately refuses a production localhost/non-HTTPS
value so canonical links, auth redirects and emails cannot silently point to
the wrong host.

## Database setup

### Existing Payly database already migrated through 0019

Run **only**:

```text
supabase/migrations/0020_release_hardening.sql
```

You can also use the identical convenience file at the project root:

```text
RUN_THIS_IN_SUPABASE_0020.sql
```

In Supabase: **SQL Editor → New query → paste the contents of the file → Run**.
Do not paste the filename itself into SQL Editor.

Migration 0020 is an additive production-hardening migration. It does not wipe
products, variants, customers or existing orders. It adds/updates the release
integrity features such as support-message grants, private screenshot bucket,
positive payable totals, manual-refund records, coupon/referral reversals,
base product price, legal acceptance snapshots and per-order payment-recipient
snapshots.

### Brand-new Supabase project

Run the SQL migrations in filename order from:

```text
supabase/migrations/0001_baseline.sql
...
supabase/migrations/0020_release_hardening.sql
```

`supabase/schema.sql` is a consolidated reference generated from all migrations
through 0020, but ordered migrations are the recommended upgrade mechanism for
an existing database.

## Create/promote an admin

After `.env.local` is configured:

```bash
PAYLY_ADMIN_PASSWORD="your-strong-password" npm run seed:admin -- --email "you@example.com"
```

On PowerShell:

```powershell
$env:PAYLY_ADMIN_PASSWORD="your-strong-password"
npm run seed:admin -- --email "you@example.com"
Remove-Item Env:PAYLY_ADMIN_PASSWORD
```

The script still accepts `--password` for compatibility, but an environment
variable is safer because command-line passwords can remain in shell history or
process listings.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Admin login is at `/admin/login`.

## Release verification

Before every production deployment, run:

```bash
npm ci
npm run verify
```

`npm run verify` runs:

```text
lint → TypeScript typecheck → tests → production build
```

Do not deploy if any step fails.

A GitHub Actions workflow at `.github/workflows/ci.yml` runs the same release
gates on pushes and pull requests. If your production build intentionally
requires live Supabase data during prerendering, configure appropriate CI
secrets or mark those pages dynamic rather than weakening production URL/key
validation.

## Manual release smoke test

Before launch, test one real low-value order from start to finish:

1. Public product + plan selection.
2. Checkout validation and legal acceptance.
3. InstaPay/Telda instructions show the configured recipient.
4. Close the tab and reopen the secure tracking link; payment can still be continued.
5. Submit transfer reference/screenshot.
6. Admin verifies payment.
7. Admin moves the order to Processing.
8. Admin adds fulfillment details and marks Fulfilled.
9. Customer sees/copies/opens the delivered details from tracking/account.
10. Customer can submit a review only after fulfillment.
11. Test a rejected payment and successful resubmission.
12. Test a manual refund on a paid test order and confirm referral/coupon reversal.

Also test the public and admin UI at mobile, tablet and desktop widths.

## Manual payment model

Payly's intended flow is:

```text
Customer orders
→ chooses InstaPay or Telda
→ sends EGP manually
→ submits transfer reference/proof
→ admin manually verifies
→ admin fulfills the app subscription
→ customer receives/tracks delivery
```

The project must not be changed to automatically collect cards, automatically
verify InstaPay/Telda, maintain a customer wallet, or convert EGP to another
currency unless the business model is intentionally changed in the future.

## Storage

Migration 0020 creates/forces the `payment-screenshots` bucket to be private,
limited to 5 MB images (PNG/JPEG/WebP). Product/brand images are public assets,
while payment evidence is never public and admins receive only short-lived
signed access URLs.

## Legal and third-party subscriptions

The included Terms, Privacy Policy and Refund Policy are operational defaults,
not a substitute for legal advice. Review them for your actual Egyptian
business before launch. Also verify that each third-party subscription you
list can be supplied using your intended fulfillment method and provider terms.
Do not claim to be an official reseller/partner unless that is true.

## Security notes

- Prices, plan ownership, quantity limits and payment amounts are recalculated/validated server-side and in the database.
- Admin membership is checked server-side against `admin_users`.
- Service-role code is isolated to server-only modules.
- Payment screenshots are private and image magic bytes/dimensions/size are validated.
- Guest tracking uses high-entropy tokens and sensitive lookup endpoints fail closed when rate limiting is unavailable.
- Paid-order refunds use a dedicated atomic RPC and audit record.
- CSP uses a per-request nonce and `strict-dynamic`; clickjacking/MIME/HSTS/referrer headers are set globally.
- RLS is enabled on all application tables; the service role is used only behind authenticated/validated server routes.

## Current schema version

**0020_release_hardening.sql**


## Security Advisor follow-up (0021)

After `0020_release_hardening.sql`, run `supabase/migrations/0021_public_reviews_security_invoker.sql` on existing projects. It converts `public.public_reviews` to a Postgres `security_invoker` view while keeping the original customer name and sensitive review identifiers unavailable to public API roles.
