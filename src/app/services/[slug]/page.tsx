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
import { getServerLocale } from '@/lib/i18n/server';
import { localizeProduct } from '@/lib/i18n/localize';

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
  const [summary, reviews, headerStore, locale] = await Promise.all([
    getReviewSummary(product.id),
    getApprovedReviews(product.id, 8),
    headers(),
    getServerLocale(),
  ]);
  const isAr = locale === 'ar';
  const localized = localizeProduct(product, locale);
  const nonce = headerStore.get('x-nonce') ?? undefined;

  const activeVariants = (product.variants ?? []).filter((variant) => variant.active);
  const variantPrices = activeVariants.map((variant) => Number(variant.price_egp));
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: localized.name,
    description: localized.short_description, ...(product.image_url ? { image: product.image_url } : {}),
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
    <div className="container-page pb-24 pt-8 sm:pt-10 lg:pb-12">
      <ProductViewTracker productId={product.id} slug={product.slug} />
      <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <Link
        href="/services"
        className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-soft transition hover:border-line-strong hover:text-ink"
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M10 3.5 5.5 8 10 12.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {isAr ? 'الرجوع للمتجر' : 'Back to store'}
      </Link>

      <ProductPlanSelector product={product} reviewAverage={summary.average} reviewCount={summary.count} />

      <section className="card mt-8 p-6 sm:p-8">
        <div>
          <p className="section-kicker">{isAr ? 'تقييمات موثقة' : 'Verified feedback'}</p>
          <h2 className="section-title mt-1.5">{isAr ? 'آراء العملاء' : 'Customer reviews'}</h2>
          <p className="mt-2 text-sm text-ink-soft">
            {isAr
              ? 'العملاء اللي استلموا طلبهم فعلياً هما بس اللي يقدروا يكتبوا تقييم.'
              : 'Only customers with a fulfilled Payly order can submit a review.'}
          </p>
        </div>
        {reviews.length === 0 ? (
          <div className="mt-5 rounded-xl border border-line bg-recessed/50 p-6 text-sm text-ink-soft">
            {isAr ? 'مفيش تقييمات منشورة للمنتج ده لسه.' : 'No approved reviews yet.'}
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <article key={review.id} className="rounded-xl border border-line bg-canvas/50 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold tracking-[0.1em] text-gold" aria-label={isAr ? `${review.rating} من 5 نجوم` : `${review.rating} out of 5 stars`}>
                    <span aria-hidden="true">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                  </span>
                  <span className="text-xs text-ink-muted tabular">{formatDate(review.created_at, locale)}</span>
                </div>
                {review.title && <h3 className="mt-3 text-sm font-semibold text-ink">{review.title}</h3>}
                <p className="mt-2 text-sm leading-6 text-ink-soft">{review.comment}</p>
                <p className="mt-3 border-t border-line pt-3 text-xs font-semibold text-ink">{review.customer_name}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
