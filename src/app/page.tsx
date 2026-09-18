import Image from 'next/image';
import Link from 'next/link';
import { getFeaturedProducts } from '@/lib/products';
import { getSettings } from '@/lib/settings';
import { getRecentApprovedReviews } from '@/lib/reviews';
import { ProductCard } from '@/components/ProductCard';
import { formatDate } from '@/lib/format';

function CheckIcon({ tone = 'purple' }: { tone?: 'purple' | 'blue' | 'pink' | 'green' }) {
  const styles = {
    purple: 'bg-[#eee8ff] text-[#4d2ab7]',
    blue: 'bg-[#e8f5ff] text-[#1769aa]',
    pink: 'bg-[#fff0f8] text-[#b83280]',
    green: 'bg-[#e9fbf2] text-[#087a4b]',
  };
  return <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-sm ${styles[tone]}`}>✓</span>;
}

export default async function HomePage() {
  const [products, settings, reviews] = await Promise.all([
    getFeaturedProducts(),
    getSettings(),
    getRecentApprovedReviews(3),
  ]);

  const topProducts = products.slice(0, 6);

  return (
    <div className="pb-2">
      <section className="container-page pt-4 sm:pt-6">
        <div className="hero-shell px-6 py-10 sm:px-10 sm:py-14 lg:px-12 lg:py-16">
          <div className="premium-grid absolute inset-0 opacity-80" />
          <div className="ambient-orb -right-20 -top-24 h-80 w-80 bg-[#8b62ff]/[0.16] blur-2xl" />
          <div className="ambient-orb bottom-[-150px] left-[28%] h-96 w-96 bg-[#53c9ff]/10 blur-3xl animation-delay-2" />
          <div className="ambient-orb -bottom-20 -left-16 h-56 w-56 bg-[#ff9bd5]/10 blur-3xl" />

          <div className="relative grid gap-10 lg:grid-cols-[1.08fr_.92fr] lg:items-center">
            <div className="max-w-2xl animate-rise">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-purple/10 bg-white/[0.78] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5a35bd] shadow-sm backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald shadow-[0_0_0_4px_rgba(18,183,106,.12)]" />
                Payly · premium app subscriptions
              </div>
              <h1 className="max-w-[720px] font-display text-[3.3rem] font-semibold leading-[0.95] tracking-[-0.04em] text-[#24114f] sm:text-[4.2rem] lg:text-[5.15rem]">
                Your favorite apps,
                <span className="block bg-gradient-to-r from-[#4d21c4] via-[#7650e8] to-[#1786c8] bg-clip-text text-transparent">paid locally in EGP.</span>
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-7 text-[#5f4b94]/[0.92] sm:text-base">
                Choose a subscription, select the right plan, pay manually with InstaPay or Telda, submit your payment details, and track fulfillment from one cleaner, more premium experience.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <div className="relative h-[72px] w-[240px] overflow-hidden rounded-2xl shadow-[0_14px_34px_rgba(76,35,177,.22)] ring-1 ring-purple/[0.15] sm:h-[80px] sm:w-[260px]" aria-label="Payly">
                  <Image src="/payly-brand-logo.png" alt="Payly" fill priority className="object-cover" sizes="260px" />
                </div>
                <div className="mini-stat min-w-[150px]">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-purple/70">Payment flow</p>
                  <p className="mt-2 text-lg font-extrabold text-ink">InstaPay & Telda</p>
                  <p className="mt-1 text-xs text-ink-soft">No automatic card charging</p>
                </div>
              </div>

              <form action="/services" className="mt-7 flex max-w-[560px] overflow-hidden rounded-[24px] border border-white/90 bg-white/[0.92] p-1.5 shadow-[0_16px_40px_rgba(70,42,148,.14)] backdrop-blur transition focus-within:-translate-y-0.5 focus-within:ring-4 focus-within:ring-purple/10">
                <input name="q" aria-label="Search subscriptions" placeholder="Search subscriptions..." className="min-w-0 flex-1 border-0 bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-slate-400" />
                <button aria-label="Search" className="btn-primary h-12 w-12 shrink-0 px-0 py-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6b579e]">
                <span>EGP pricing</span>
                <span>Human verification</span>
                <span>Order tracking</span>
              </div>
            </div>

            <div className="relative animate-rise-delay-1">
              <div className="section-shell bg-white/[0.44] p-4 sm:p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-purple/70">Featured apps</p>
                    <h2 className="mt-2 font-display text-[2.2rem] font-semibold leading-none tracking-[-0.03em] text-[#24114f]">Pick a product, then choose the plan.</h2>
                  </div>
                  <span className="rounded-full border border-white/75 bg-white/[0.85] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-purple shadow-sm">Live catalog</span>
                </div>

                {topProducts.length > 0 ? (
                  <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {topProducts.map((product) => (
                      <div key={product.id} className="logo-float">
                        <Link
                          href={`/services/${product.slug}`}
                          aria-label={`View ${product.name} subscription`}
                          title={`View ${product.name}`}
                          className="app-logo-tile group"
                        >
                          {product.image_url ? (
                            <Image
                              src={product.image_url}
                              alt={`${product.name} logo`}
                              width={96}
                              height={96}
                              className="h-full w-full object-contain p-3 transition-transform duration-300 ease-out group-hover:scale-110 group-focus-visible:scale-110"
                            />
                          ) : (
                            <span className="text-2xl font-extrabold text-[#4d2ab7] transition-transform duration-300 group-hover:scale-110 group-focus-visible:scale-110">
                              {product.name.charAt(0)}
                            </span>
                          )}
                          <span className="app-logo-launch" aria-hidden="true">↗</span>
                          <span className="sr-only">Open {product.name}</span>
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-6 flex h-44 items-center justify-center rounded-[28px] border border-purple/10 bg-white/70 text-5xl font-extrabold text-purple shadow-xl backdrop-blur">P</div>
                )}

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[
                    ['1', 'Choose app', 'Open any product page'],
                    ['2', 'Pick plan', 'Select the exact variant'],
                    ['3', 'Checkout', 'Pay locally and track it'],
                  ].map(([step, title, body]) => (
                    <div key={title} className="mini-stat">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-purple/70">Step {step}</p>
                      <p className="mt-2 font-semibold text-ink">{title}</p>
                      <p className="mt-1 text-xs leading-5 text-ink-soft">{body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-10 sm:py-12">
        <div className="flex items-end justify-between gap-4 animate-rise-delay-1">
          <div>
            <p className="section-kicker">Browse favorites</p>
            <h2 className="section-title mt-2">Popular subscriptions</h2>
            <p className="mt-2 text-sm text-ink-soft">Featured app subscriptions available through Payly</p>
          </div>
          <Link href="/services" className="group text-xs font-bold uppercase tracking-[0.16em] text-purple">View all <span className="inline-block transition-transform group-hover:translate-x-1">→</span></Link>
        </div>
        {products.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {products.slice(0, 5).map((product) => <ProductCard key={product.id} product={product} compact />)}
          </div>
        ) : <div className="premium-panel mt-8 p-8 text-center text-sm text-ink-soft">No subscriptions are published yet. Add some from the admin dashboard.</div>}
      </section>

      <section id="how-it-works" className="container-page py-2 sm:py-4">
        <div className="section-shell overflow-hidden bg-[linear-gradient(135deg,rgba(255,255,255,.96),rgba(248,244,255,.92),rgba(237,248,255,.92))] px-6 py-10 sm:px-8 sm:py-12">
          <div className="ambient-orb -right-24 top-4 h-64 w-64 bg-[#7c4dff]/[0.08] blur-3xl" />
          <div className="relative">
            <div className="max-w-lg">
              <p className="section-kicker">Simple by design</p>
              <h2 className="section-title mt-2">Four steps. No card checkout.</h2>
            </div>
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['01', 'Choose a subscription', 'Browse the catalog and see the full EGP price before you buy.', 'from-[#eee8ff] to-[#f7f4ff] text-purple'],
                ['02', 'Pay locally', 'Send the exact EGP amount via InstaPay or Telda. Payly never auto-charges a card.', 'from-[#e8f5ff] to-[#f4faff] text-[#1769aa]'],
                ['03', 'Submit proof', 'Enter your payment reference and, if needed, upload a payment screenshot.', 'from-[#fff0f8] to-[#fff8fc] text-[#b83280]'],
                ['04', 'We verify & fulfill', 'An admin verifies your payment manually, then delivers your subscription.', 'from-[#e9fbf2] to-[#f5fffa] text-[#087a4b]'],
              ].map(([number, title, body, tone]) => (
                <div key={title} className="card premium-card p-5">
                  <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-extrabold shadow-sm ${tone}`}>{number}</span>
                  <p className="mt-5 font-semibold text-ink">{title}</p>
                  <p className="mt-2 text-sm leading-6 text-ink-soft">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-14">
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="premium-panel relative overflow-hidden p-6 lg:col-span-1">
            <div className="absolute right-0 top-0 h-28 w-28 rounded-full bg-purple-pale blur-3xl" />
            <p className="relative section-kicker">Built for confidence</p>
            <h2 className="relative section-title mt-2">Why Payly?</h2>
            <div className="relative mt-6 space-y-5 text-sm text-ink-soft">
              <p className="flex gap-3"><CheckIcon tone="purple"/><span><strong className="text-ink">Local payment:</strong> InstaPay and Telda only, in EGP.</span></p>
              <p className="flex gap-3"><CheckIcon tone="blue"/><span><strong className="text-ink">Human verification:</strong> every submitted payment is checked before fulfillment.</span></p>
              <p className="flex gap-3"><CheckIcon tone="pink"/><span><strong className="text-ink">Clear tracking:</strong> see your order, payment, and fulfillment status.</span></p>
              <p className="flex gap-3"><CheckIcon tone="green"/><span><strong className="text-ink">Support:</strong> contact us at {settings.support_email || 'the support page'}{settings.support_whatsapp ? ' or WhatsApp' : ''}.</span></p>
            </div>
          </div>
          <div className="lg:col-span-2">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="section-kicker">Real orders, real feedback</p>
                <h2 className="section-title mt-2">Verified customer reviews</h2>
                <p className="mt-2 text-sm text-ink-soft">Reviews can only be submitted for fulfilled Payly orders.</p>
              </div>
            </div>
            {reviews.length ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {reviews.map((review) => (
                  <article key={review.id} className="card premium-card p-5">
                    <p className="tracking-[0.12em] text-gold" aria-label={`${review.rating} out of 5 stars`}><span aria-hidden="true">{'★'.repeat(review.rating)}<span className="text-slate-200">{'★'.repeat(5-review.rating)}</span></span></p>
                    {review.title && <p className="mt-3 font-semibold text-ink">{review.title}</p>}
                    <p className="mt-2 line-clamp-4 text-sm leading-6 text-ink-soft">{review.comment}</p>
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="text-xs font-semibold text-ink">{review.customer_name} · Verified purchase</p>
                      <p className="mt-1 text-[10px] text-ink-soft">{review.product_name ? `${review.product_name} · ` : ''}{formatDate(review.created_at)}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="premium-panel mt-4 p-6 text-sm text-ink-soft">No verified reviews have been published yet.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
