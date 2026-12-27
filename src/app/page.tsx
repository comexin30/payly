import Image from 'next/image';
import Link from 'next/link';
import { getFeaturedProducts } from '@/lib/products';
import { getSettings } from '@/lib/settings';
import { getRecentApprovedReviews } from '@/lib/reviews';
import { ProductCard } from '@/components/ProductCard';
import { formatDate, formatEGP } from '@/lib/format';
import type { Product } from '@/lib/types';

function startingPrice(product: Product): number {
  const active = (product.variants ?? []).filter((variant) => variant.active);
  return active.length > 0
    ? Math.min(...active.map((variant) => Number(variant.price_egp)))
    : Number(product.price_egp);
}

function CheckMark() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="M3.2 8.4 6.4 11.6 12.8 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function HomePage() {
  const [products, settings, reviews] = await Promise.all([
    getFeaturedProducts(),
    getSettings(),
    getRecentApprovedReviews(3),
  ]);

  const topProducts = products.slice(0, 6);

  return (
    <div className="pb-6">
      <section className="border-b border-line bg-gradient-to-b from-surface to-canvas">
        <div className="ledger-grid">
          <div className="container-page grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14 lg:py-20">
            <div className="max-w-xl animate-rise">
              <h1 className="font-display text-[2.65rem] font-semibold leading-[1.03] tracking-[-0.03em] text-ink sm:text-[3.5rem] lg:text-[4.25rem]">
                Your favorite apps, settled locally in EGP.
              </h1>
              <p className="mt-5 max-w-[52ch] text-[15px] leading-7 text-ink-soft sm:text-base">
                Choose a subscription plan, transfer the exact EGP amount via InstaPay or Telda, submit your reference, and track manual verification through delivery.
              </p>

              <form
                action="/services"
                className="mt-8 flex max-w-[500px] items-center gap-2 rounded-xl border border-line-strong bg-surface p-1.5 shadow-card transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/10"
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
                  className="min-w-0 flex-1 border-0 bg-transparent px-1.5 py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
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

            <div className="vault-panel animate-rise-delay-1 rounded-2xl p-5 text-white sm:p-6">
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-medium text-accent-bright">Live catalog</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-white">
                    Featured subscriptions
                  </h2>
                </div>
                <span className="rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-white/80 tabular">
                  {products.length} {products.length === 1 ? 'app' : 'apps'}
                </span>
              </div>

              {topProducts.length > 0 ? (
                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {topProducts.map((product) => {
                    const price = startingPrice(product);
                    const hasVariants = (product.variants ?? []).some((variant) => variant.active);
                    return (
                      <Link
                        key={product.id}
                        href={`/services/${product.slug}`}
                        className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-accent-bright/45 hover:bg-white/[0.09]"
                      >
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface p-1.5">
                          {product.image_url ? (
                            <Image
                              src={product.image_url}
                              alt={`${product.name} logo`}
                              width={40}
                              height={40}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="font-display text-lg font-semibold text-ink">
                              {product.name.charAt(0)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white transition-colors group-hover:text-accent-bright">
                            {product.name}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-white/65 tabular">
                            {hasVariants ? 'From ' : ''}{formatEGP(price)}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-8 text-center text-sm text-white/65">
                  No subscriptions are published yet.
                </div>
              )}

              <div className="mt-5 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4 text-left">
                {[
                  ['01', 'Pick a plan'],
                  ['02', 'Pay in EGP'],
                  ['03', 'Verified delivery'],
                ].map(([num, label], index) => (
                  <div key={num} className={index === 0 ? 'pr-3' : index === 1 ? 'px-3' : 'pl-3'}>
                    <p className="text-[11px] font-semibold text-accent-bright tabular">{num}</p>
                    <p className="mt-0.5 text-xs font-medium text-white/85">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="section-kicker">Available now</p>
            <h2 className="section-title mt-1.5">Popular subscriptions</h2>
            <p className="mt-2 text-sm text-ink-soft">Featured app plans priced directly in EGP.</p>
          </div>
          <Link href="/services" className="text-sm font-semibold text-accent hover:text-accent-hover hover:underline">
            View all subscriptions
          </Link>
        </div>

        {products.length > 0 ? (
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {products.slice(0, 5).map((product) => (
              <ProductCard key={product.id} product={product} compact />
            ))}
          </div>
        ) : (
          <div className="card mt-7 p-8 text-center text-sm text-ink-soft">
            No subscriptions are published yet. Add products from the admin dashboard.
          </div>
        )}
      </section>

      <section id="how-it-works" className="container-page py-2 sm:py-4">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-10">
          <div className="max-w-lg">
            <p className="section-kicker">How settlement works</p>
            <h2 className="section-title mt-1.5">Four steps. No card checkout.</h2>
          </div>
          <div className="mt-8 grid divide-y divide-line border-t border-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {[
              ['01', 'Choose a subscription', 'Browse the catalog and review the full EGP price before ordering.'],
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

      <section className="container-page py-12 sm:py-16">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="vault-panel rounded-2xl p-6 text-white sm:p-7">
            <p className="text-xs font-medium text-accent-bright">Built for trust</p>
            <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">
              Why Payly
            </h2>
            <ul className="mt-6 space-y-4 text-sm leading-6 text-white/75">
              <li className="flex gap-3">
                <CheckMark />
                <span><strong className="font-semibold text-white">Local payment:</strong> InstaPay and Telda transfers only, settled in EGP.</span>
              </li>
              <li className="flex gap-3">
                <CheckMark />
                <span><strong className="font-semibold text-white">Human verification:</strong> every submission is reviewed manually before delivery.</span>
              </li>
              <li className="flex gap-3">
                <CheckMark />
                <span><strong className="font-semibold text-white">Order tracking:</strong> inspect payment review and fulfillment updates anytime.</span>
              </li>
              <li className="flex gap-3">
                <CheckMark />
                <span><strong className="font-semibold text-white">Direct support:</strong> reach us at {settings.support_email || 'the support page'}{settings.support_whatsapp ? ' or WhatsApp' : ''}.</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <div>
              <p className="section-kicker">Verified orders</p>
              <h2 className="section-title mt-1.5">Customer reviews</h2>
              <p className="mt-2 text-sm text-ink-soft">Reviews can only be submitted after an order is fulfilled.</p>
            </div>
            {reviews.length > 0 ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
            ) : (
              <div className="card mt-6 p-6 text-sm text-ink-soft">
                No verified reviews have been published yet.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
