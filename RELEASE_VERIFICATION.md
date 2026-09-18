# Payly Production Hardening — Verification Report

Date: 2026-09-15

## Scope
This release preserves the existing Payly model: EGP only, InstaPay/Telda only, manual payment verification, app subscriptions, no wallet, no automatic payment processing, and no USD conversion.

## Implemented hardening
- Customer support table privileges corrected while retaining RLS.
- Secure order recovery/payment resubmission via guest tokens.
- Final totals cannot fall below EGP 1.
- Paid orders cannot be generically cancelled; manual refunds use a dedicated audited RPC.
- Refunds reverse referral qualification and coupon redemptions atomically.
- Enabled payment methods require a recipient; recipient/link are snapshotted onto each order.
- Product + subscription-option saves are transactional.
- Stable base product price is preserved when variants are archived/disabled.
- Terms acceptance/version is stored on orders.
- Customer email removed from public tracking URLs.
- Public review names are masked through a public view.
- Transactional notifications are awaited.
- Production site URL is validated and cannot silently fall back to localhost.
- JSON-LD is serialized safely for script context.
- Private payment screenshot bucket is created/forced private.
- Customer/admin support failure states and pagination improved.
- Fulfillment Copy/Open controls added.
- Featured-product fallback, analytics/refund accounting, search handling, accessibility and error pages improved.
- CI workflow and `npm run verify` release gate added.

## Checks completed in this workspace
- TypeScript/TSX syntax/transpile scan: 138 files, 0 syntax errors.
- Local import resolution scan: 0 missing local imports.
- Security/logic tests (fallback isolated runner): 48 passed, 0 failed.
- Secret scan: 0 embedded JWT/API/private-key patterns found.
- package.json and package-lock.json root dependencies match.
- `RUN_THIS_IN_SUPABASE_0020.sql` is identical to `supabase/migrations/0020_release_hardening.sql`.

## Environment limitation
A clean dependency install could not be completed in this sandbox because npm registry access timed out. The partially populated `node_modules` tree is intentionally excluded from the release ZIP. Consequently the normal full pipeline (`npm ci`, ESLint, full TypeScript typecheck, Next production build) must be run on the deployment machine before release.

The attempted full typecheck in this sandbox failed only because the partial dependency tree is missing type packages (`node`, `react`, `react-dom`, etc.); this is not treated as a successful typecheck or as proof of a source-code defect.

## Required release gate on your machine
Run from a clean extracted project directory:

```bash
npm ci
npm run verify
```

`npm run verify` executes lint, TypeScript typecheck, tests, and production build. Do not deploy if any step reports an error.

## Existing Supabase project upgrade
If your existing database is already through migration 0019, run `RUN_THIS_IN_SUPABASE_0020.sql` once in Supabase SQL Editor. It is designed as a non-destructive upgrade and does not intentionally delete existing products, variants, customers, orders, payments, or settings.

Back up the production database before any schema migration as standard release practice.
