import Link from 'next/link';
import { getActiveProducts } from '@/lib/products';
import { getSettings } from '@/lib/settings';
import { getRecentApprovedReviews } from '@/lib/reviews';
import { HomeCatalogSection } from '@/components/HomeCatalogSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { formatDate } from '@/lib/format';
import { whatsappHref } from '@/lib/whatsapp';

function GoldCheck() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="mt-0.5 h-4 w-4 shrink-0 text-accent"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="M3.2 8.4 6.4 11.6 12.8 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MutedCross() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="mt-0.5 h-4 w-4 shrink-0 text-danger/85"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" strokeLinecap="round" />
    </svg>
  );
}

export default async function HomePage() {
  const [products, settings, reviews] = await Promise.all([
    getActiveProducts(),
    getSettings(),
    getRecentApprovedReviews(3),
  ]);

  const whatsappGeneralHref = whatsappHref(
    settings.support_whatsapp,
    'Hi Payly, I have a question before transferring.'
  );
  const whatsappRequestHref = whatsappHref(
    settings.support_whatsapp,
    "Hi Payly, I'd like to request an app subscription that isn't listed yet."
  );

  return (
    <div className="pb-6">
      {/* 1. Split Hero with Track Order Preview Mockup */}
      <section className="border-b border-line bg-gradient-to-b from-obsidian to-canvas">
        <div className="ledger-grid">
          <div className="container-page grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:gap-14 lg:py-20">
            <div className="max-w-xl animate-rise">
              <h1 className="font-display text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.03em] text-ink sm:text-[3.4rem] lg:text-[4.15rem]">
                Your favorite apps, settled locally in EGP.
              </h1>
              <p className="mt-5 max-w-[52ch] text-[15px] leading-7 text-ink-soft sm:text-base">
                Choose a subscription plan, transfer the exact EGP amount via InstaPay or Telda, submit your reference, and track manual verification through delivery.
              </p>

              <form
                action="/services"
                className="mt-8 flex max-w-[500px] items-center gap-2 rounded-xl border border-line-strong bg-surface p-1.5 shadow-card transition-colors focus-within:border-accent/60"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="ml-2.5 h-4 w-4 shrink-0 text-ink-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m16 16 4 4" strokeLinecap="round" />
                </svg>
                <input
                  name="q"
                  aria-label="Search subscriptions"
                  placeholder="Search subscriptions, apps, or plans…"
                  className="search-input-clean min-w-0 flex-1 border-0 bg-transparent px-1.5 py-2 text-sm text-ink outline-none ring-0 placeholder:text-ink-muted focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none"
                />
                <button type="submit" className="btn-primary shrink-0 px-4 py-2 text-xs">
                  Search
                </button>
              </form>

              <dl className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6 text-xs text-ink-soft">
                <div>
                  <dt className="sr-only">Currency</dt>
                  <dd className="font-medium text-ink">EGP-only pricing</dd>
                </div>
                <span className="hidden h-3 w-px bg-line sm:inline-block" aria-hidden="true" />
                <div>
                  <dt className="sr-only">Payment methods</dt>
                  <dd className="font-medium text-ink">InstaPay &amp; Telda</dd>
                </div>
                <span className="hidden h-3 w-px bg-line sm:inline-block" aria-hidden="true" />
                <div>
                  <dt className="sr-only">Verification</dt>
                  <dd className="font-medium text-ink">Human verification</dd>
                </div>
              </dl>
            </div>

            {/* Realistic Track Order UI Preview Mockup */}
            <div className="relative animate-rise-delay-1 lg:px-4">
              {/* Subtle Floating App Pills */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-3 -top-4 z-10 hidden items-center gap-2 rounded-full border border-accent/25 bg-obsidian/95 px-3 py-1.5 text-[11px] font-medium text-ink shadow-card sm:flex"
              >
                <span className="h-2 w-2 rounded-full bg-accent" />
                ChatGPT
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 top-8 z-10 hidden items-center gap-2 rounded-full border border-line-strong bg-obsidian/95 px-3 py-1.5 text-[11px] font-medium text-ink shadow-card sm:flex"
              >
                <span className="h-2 w-2 rounded-full bg-status-green" />
                Spotify
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-3 left-6 z-10 hidden items-center gap-2 rounded-full border border-line-strong bg-obsidian/95 px-3 py-1.5 text-[11px] font-medium text-ink shadow-card sm:flex"
              >
                <span className="h-2 w-2 rounded-full bg-status-blue" />
                Canva
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-1 -bottom-3 z-10 hidden items-center gap-2 rounded-full border border-line-strong bg-obsidian/95 px-3 py-1.5 text-[11px] font-medium text-ink shadow-card sm:flex"
              >
                <span className="h-2 w-2 rounded-full bg-danger" />
                YouTube
              </div>

              <div className="vault-panel rounded-2xl p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <p className="text-[11px] font-medium text-ink-muted">Order tracking preview</p>
                    <p className="mt-1 font-display text-xl font-semibold tracking-[-0.02em] text-ink tabular">
                      Order #PAY-2026-0418
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-accent/35 bg-accent px-2.5 py-1 text-[11px] font-semibold text-on-accent">
                    Delivered
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
                  <div>
                    <p className="text-sm font-semibold text-ink">ChatGPT</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded border border-line bg-recessed px-2 py-0.5 text-ink-soft">
                        InstaPay
                      </span>
                      <span className="rounded border border-accent/25 bg-accent-pale px-2 py-0.5 text-accent-bright">
                        New account
                      </span>
                    </div>
                  </div>
                  <p className="text-lg font-bold tracking-tight text-accent-bright tabular">
                    EGP 300
                  </p>
                </div>

                <ol className="mt-5 space-y-4 border-l border-accent/30 pl-5">
                  <li className="relative">
                    <span className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-accent ring-4 ring-obsidian" />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">InstaPay transfer received</p>
                      <span className="text-[11px] text-ink-muted tabular">14:12</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">Reference submitted for EGP 300</p>
                  </li>
                  <li className="relative">
                    <span className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-accent ring-4 ring-obsidian" />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">Human verification</p>
                      <span className="text-[11px] text-ink-muted tabular">14:24</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">Checked manually by the Payly desk</p>
                  </li>
                  <li className="relative">
                    <span className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-status-green ring-4 ring-obsidian" />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-semibold text-status-green">Delivered</p>
                      <span className="text-[11px] text-ink-muted tabular">14:29</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">Subscription access sent to order page</p>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Single Unified Catalog Section with Category Filter Tabs + Request an App card */}
      <HomeCatalogSection products={products} whatsappRequestHref={whatsappRequestHref} />

      {/* 3. Single How Settlement Works 4-step section */}
      <section id="how-it-works" className="container-page py-4 sm:py-6">
        <div className="card p-6 sm:p-10">
          <div className="max-w-lg">
            <p className="section-kicker">How settlement works</p>
            <h2 className="section-title mt-1.5">Four steps. No card checkout.</h2>
          </div>
          <div className="mt-8 grid divide-y divide-line border-t border-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {[
              ['01', 'Choose a subscription', 'Browse the catalog, pick your plan and account type, and view the full EGP price.'],
              ['02', 'Pay locally', 'Transfer the exact EGP total via InstaPay or Telda. Payly never auto-charges a card.'],
              ['03', 'Submit proof', 'Enter your transfer reference and attach a payment screenshot if needed.'],
              ['04', 'Verify and fulfill', 'A person checks the payment manually, then delivers your subscription details.'],
            ].map(([number, title, body], index) => (
              <div
                key={number}
                className={
                  index === 0
                    ? 'py-6 lg:pb-2 lg:pr-6 lg:pt-7'
                    : index === 3
                    ? 'py-6 lg:pb-2 lg:pl-6 lg:pt-7'
                    : 'py-6 lg:px-6 lg:pb-2 lg:pt-7'
                }
              >
                <p className="text-xs font-semibold text-accent tabular">{number}</p>
                <p className="mt-3 text-base font-semibold text-ink">{title}</p>
                <p className="mt-2 text-sm leading-6 text-ink-soft">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Comparison Block: Why Payly vs. Paying Directly */}
      <section className="container-page py-12 sm:py-16">
        <div className="max-w-xl">
          <p className="section-kicker">Side by side</p>
          <h2 className="section-title mt-1.5">Why Payly vs. Paying Directly</h2>
          <p className="mt-2 text-sm text-ink-soft">
            Built for local EGP buyers who don&apos;t want foreign card declines or recurring surprise charges.
          </p>
        </div>

        <div className="mt-7 grid gap-5 lg:grid-cols-2">
          <div className="card p-6 sm:p-7">
            <p className="text-xs font-semibold text-ink-muted">Traditional checkout</p>
            <h3 className="mt-1.5 font-display text-2xl font-semibold text-ink">Paying Directly</h3>
            <ul className="mt-5 space-y-3.5 border-t border-line pt-5 text-sm leading-6 text-ink-soft">
              <li className="flex gap-3">
                <MutedCross />
                <span>Requires USD or international card access</span>
              </li>
              <li className="flex gap-3">
                <MutedCross />
                <span>Bank FX markups and surprise auto-renewals</span>
              </li>
              <li className="flex gap-3">
                <MutedCross />
                <span>Frequent card declines on local accounts</span>
              </li>
            </ul>
          </div>

          <div className="vault-panel rounded-2xl p-6 sm:p-7">
            <p className="text-xs font-semibold text-accent">Local manual flow</p>
            <h3 className="mt-1.5 font-display text-2xl font-semibold text-ink">Paying with Payly</h3>
            <ul className="mt-5 space-y-3.5 border-t border-line pt-5 text-sm leading-6 text-ink-soft">
              <li className="flex gap-3">
                <GoldCheck />
                <span><strong className="font-semibold text-ink">Pay in EGP</strong> via InstaPay or Telda</span>
              </li>
              <li className="flex gap-3">
                <GoldCheck />
                <span><strong className="font-semibold text-ink">Fixed EGP total</strong> with no auto-renewal</span>
              </li>
              <li className="flex gap-3">
                <GoldCheck />
                <span><strong className="font-semibold text-ink">Human-verified</strong> local transfer and live tracking</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 5. Transparency / Fulfillment Promise (+ Verified Reviews ONLY if reviews exist) */}
      <section className="container-page py-2 sm:py-4">
        <div className="card p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] lg:items-center">
            <div>
              <p className="section-kicker">Transparency promise</p>
              <h2 className="section-title mt-1.5">Clear timelines, real humans.</h2>
              <p className="mt-2.5 text-sm leading-6 text-ink-soft">
                Every transfer is checked directly by our team—no automated bots pretending a payment cleared.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-recessed/70 p-4">
                <p className="text-xs font-medium text-ink-muted">Typical verification</p>
                <p className="mt-2 text-sm font-semibold text-ink tabular">~15–30 mins</p>
                <p className="mt-1 text-xs text-ink-soft">during working hours</p>
              </div>
              <div className="rounded-xl border border-line bg-recessed/70 p-4">
                <p className="text-xs font-medium text-ink-muted">Working hours</p>
                <p className="mt-2 text-sm font-semibold text-ink tabular">12 PM – 12 AM</p>
                <p className="mt-1 text-xs text-ink-soft">Cairo time, daily</p>
              </div>
              <div className="rounded-xl border border-accent/25 bg-accent-pale/55 p-4">
                <p className="text-xs font-medium text-accent">Direct support</p>
                <p className="mt-2 text-sm font-semibold text-ink">Need help?</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <Link href="/support" className="font-semibold text-accent-bright hover:underline">
                    Support page
                  </Link>
                  {whatsappGeneralHref && (
                    <a
                      href={whatsappGeneralHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-accent-bright hover:underline"
                    >
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {reviews.length > 0 && (
          <div className="mt-10">
            <div>
              <p className="section-kicker">Verified orders</p>
              <h2 className="section-title mt-1.5">Customer reviews</h2>
              <p className="mt-2 text-sm text-ink-soft">Only fulfilled Payly orders can submit a review.</p>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((review) => (
                <article key={review.id} className="card flex h-full flex-col p-5">
                  <p className="tracking-[0.14em] text-gold" aria-label={`${review.rating} out of 5 stars`}>
                    <span aria-hidden="true">
                      {'★'.repeat(review.rating)}
                      <span className="text-line">{'★'.repeat(5 - review.rating)}</span>
                    </span>
                  </p>
                  {review.title && <p className="mt-3 text-sm font-semibold text-ink">{review.title}</p>}
                  <p className="mt-2 line-clamp-4 flex-1 text-sm leading-6 text-ink-soft">{review.comment}</p>
                  <div className="mt-4 border-t border-line pt-3">
                    <p className="text-xs font-semibold text-ink">{review.customer_name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular">
                      {review.product_name ? `${review.product_name}, ` : ''}{formatDate(review.created_at)}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 6. Interactive FAQ Accordion */}
      <FaqAccordion />

      {/* 7. Pre-Footer CTA Banner */}
      <section className="container-page pt-2 pb-4">
        <div className="vault-panel flex flex-col items-start justify-between gap-6 rounded-2xl p-7 sm:p-10 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-3xl">
              Have a question before transferring?
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
              Ask our team about plans, account setup, or availability during working hours (12 PM – 12 AM Cairo time).
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {whatsappGeneralHref ? (
              <a
                href={whatsappGeneralHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
              >
                Message us on WhatsApp
              </a>
            ) : (
              <Link href="/support" className="btn-primary">
                Message support
              </Link>
            )}
            <Link href="/services" className="btn-secondary">
              Browse all plans
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
