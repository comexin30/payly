import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProductBySlug } from '@/lib/products';
import { formatDate } from '@/lib/format';
import { getApprovedReviews, getReviewSummary } from '@/lib/reviews';
import { ProductViewTracker } from '@/components/ProductViewTracker';
import { ProductPlanSelector } from '@/components/ProductPlanSelector';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/siteUrl';
import { serializeJsonLd } from '@/lib/jsonLd';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  const siteUrl = getSiteUrl();
  return {
    title: product.name,
    description: product.short_description,
    alternates: { canonical: `${siteUrl}/services/${product.slug}` },
    openGraph: { title: product.name, description: product.short_description, url: `${siteUrl}/services/${product.slug}`, images: product.image_url ? [{ url: product.image_url }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [summary, reviews, headerStore] = await Promise.all([getReviewSummary(product.id), getApprovedReviews(product.id, 8), headers()]);
  const nonce = headerStore.get('x-nonce') ?? undefined;

  const activeVariants = (product.variants ?? []).filter((variant) => variant.active);
  const variantPrices = activeVariants.map((variant) => Number(variant.price_egp));
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: product.name,
    description: product.short_description, ...(product.image_url ? { image: product.image_url } : {}),
    offers: activeVariants.length > 0
      ? {
          '@type': 'AggregateOffer', priceCurrency: 'EGP',
          lowPrice: Math.min(...variantPrices), highPrice: Math.max(...variantPrices), offerCount: activeVariants.length,
          availability: 'https://schema.org/InStock',
        }
      : { '@type': 'Offer', priceCurrency: 'EGP', price: product.price_egp, availability: 'https://schema.org/InStock' },
    ...(summary.count > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: summary.average.toFixed(2), reviewCount: summary.count } } : {}),
  };

  return (
    <div className="container-page pb-24 pt-8 sm:pt-10 lg:pb-10">
      <ProductViewTracker productId={product.id} slug={product.slug} />
      <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <Link href="/services" className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/90 px-3 py-2 text-xs font-semibold text-ink-soft shadow-sm transition hover:text-purple">← Back to subscriptions</Link>

      <ProductPlanSelector product={product} reviewAverage={summary.average} reviewCount={summary.count} />

      <section className="mt-8 premium-panel p-6 sm:p-8">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="section-kicker">Verified feedback</p>
            <h2 className="section-title mt-2">Customer reviews</h2>
            <p className="mt-2 text-sm text-ink-soft">Only customers with a fulfilled Payly order can submit a review.</p>
          </div>
        </div>
        {reviews.length === 0 ? (
          <div className="premium-panel mt-4 p-6 text-sm text-ink-soft">No approved reviews yet.</div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <article key={review.id} className="card premium-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-gold" aria-label={`${review.rating} out of 5 stars`}><span aria-hidden="true">{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</span></span>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-ink-soft">{formatDate(review.created_at)}</span>
                </div>
                {review.title && <h3 className="mt-3 font-semibold text-ink">{review.title}</h3>}
                <p className="mt-2 text-sm leading-6 text-ink-soft">{review.comment}</p>
                <p className="mt-3 text-xs font-semibold text-ink">{review.customer_name} · Verified purchase</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
