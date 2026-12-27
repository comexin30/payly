import Image from 'next/image';
import Link from 'next/link';
import { Product } from '@/lib/types';
import { formatEGP } from '@/lib/format';

export function ProductCard({ product, compact = false }: { product: Product; compact?: boolean }) {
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
      <div className={`relative flex items-center justify-center overflow-hidden border-b border-line bg-recessed/60 ${compact ? 'aspect-[1.25/1]' : 'aspect-[1.3/1]'}`}>
        {product.image_url ? (
          <Image
            src={product.image_url}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-contain p-5 transition duration-200 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-line bg-surface font-display text-2xl font-semibold text-ink shadow-sm transition duration-200 group-hover:scale-105">
            {product.name.charAt(0)}
          </span>
        )}
        {product.featured && (
          <span className="absolute left-3 top-3 rounded-md bg-ink px-2 py-0.5 text-[11px] font-medium text-white">
            Popular
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="text-xs font-medium text-ink-soft">{product.category || 'Subscription'}</p>
        <h3 className="mt-1 font-display text-xl font-semibold leading-tight tracking-[-0.02em] text-ink transition-colors group-hover:text-accent">
          {product.name}
        </h3>
        <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-ink-soft">{product.short_description}</p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-muted">
              {hasOptions
                ? `From (${activeOptions.length} ${activeOptions.length === 1 ? 'plan' : 'plans'})`
                : product.duration}
            </p>
            <p className="mt-0.5 text-lg font-bold leading-none tracking-tight text-ink tabular">
              {formatEGP(displayPrice)}
            </p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-accent transition-colors group-hover:text-accent-hover group-hover:underline">
            {hasOptions ? 'View plans' : 'Select'}
          </span>
        </div>
      </div>
    </Link>
  );
}
