import Image from 'next/image';
import Link from 'next/link';
import { Product } from '@/lib/types';
import { formatEGP } from '@/lib/format';
import { translateCategory } from '@/lib/i18n/messages';
import { localizeProduct } from '@/lib/i18n/localize';
import type { Locale } from '@/lib/i18n/types';

export function ProductCard({
  product,
  compact = false,
  locale = 'en',
}: {
  product: Product;
  compact?: boolean;
  locale?: Locale;
}) {
  const isAr = locale === 'ar';
  const localized = localizeProduct(product, locale);
  const activeOptions = (product.variants ?? []).filter((variant) => variant.active);
  const hasOptions = activeOptions.length > 0;
  const displayPrice = hasOptions
    ? Math.min(...activeOptions.map((variant) => Number(variant.price_egp)))
    : Number(product.price_egp);

  return (
    <Link
      href={`/services/${product.slug}`}
      className={`group card premium-card flex h-full flex-col overflow-hidden ${compact ? '' : 'min-h-[320px]'}`}
    >
      <div className={`relative flex items-center justify-center overflow-hidden border-b border-line bg-gradient-to-b from-recessed to-surface ${compact ? 'aspect-[1.25/1]' : 'aspect-[1.3/1]'}`}>
        {product.image_url ? (
          <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl bg-[#F5F2EB] p-2.5 shadow-sm transition duration-200 ease-out group-hover:scale-[1.05]">
            <Image
              src={product.image_url}
              alt={localized.name}
              fill
              sizes="80px"
              className="object-contain p-2"
            />
          </div>
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-xl border border-accent/25 bg-accent-pale font-display text-2xl font-semibold text-accent-bright transition duration-200 group-hover:scale-105">
            {localized.name.charAt(0)}
          </span>
        )}
        {product.featured && (
          <span className="absolute start-3 top-3 rounded-md bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
            {isAr ? 'الأكثر طلباً' : 'Popular'}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="text-xs font-medium text-ink-muted">
          {translateCategory(product.category || 'Others', locale)}
        </p>
        <h3 className="mt-1 font-display text-xl font-semibold leading-tight tracking-[-0.02em] text-ink transition-colors group-hover:text-accent-bright">
          {localized.name}
        </h3>
        <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-ink-soft">{localized.short_description}</p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-muted">
              {hasOptions
                ? isAr
                  ? `يبدأ من (${activeOptions.length} ${activeOptions.length === 1 ? 'خيار' : 'خيارات'})`
                  : `From (${activeOptions.length} ${activeOptions.length === 1 ? 'option' : 'options'})`
                : localized.duration}
            </p>
            <p className="mt-0.5 text-lg font-bold leading-none tracking-tight text-ink tabular">
              {formatEGP(displayPrice, locale)}
            </p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-accent transition-colors group-hover:text-accent-bright group-hover:underline">
            {hasOptions ? (isAr ? 'عرض الخيارات' : 'View options') : (isAr ? 'اختار' : 'Select')}
          </span>
        </div>
      </div>
    </Link>
  );
}
