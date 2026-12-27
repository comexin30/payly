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
      className={`group card premium-card flex h-full flex-col overflow-hidden ${compact ? '' : 'min-h-[350px]'}`}
    >
      <div className={`relative overflow-hidden ${compact ? 'aspect-[1.15/1]' : 'aspect-[1.2/1]'} bg-[radial-gradient(circle_at_top_left,rgba(124,77,255,.18),transparent_32%),linear-gradient(145deg,#f8f4ff_0%,#fdfdff_55%,#eef8ff_100%)]`}>
        <div className="absolute inset-x-5 bottom-0 h-px bg-gradient-to-r from-transparent via-purple/[0.15] to-transparent" />
        {product.image_url ? (
          <Image
            src={product.image_url}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-contain p-5 transition duration-300 ease-out group-hover:scale-[1.06]"
          />
        ) : (
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/80 text-3xl font-extrabold text-purple shadow-sm ring-1 ring-purple/10 transition duration-300 group-hover:scale-105">
            {product.name.charAt(0)}
          </span>
        )}
        {product.featured && (
          <span className="absolute left-3 top-3 rounded-full border border-purple/10 bg-white/[0.85] px-2.5 py-1 text-[10px] font-bold text-purple shadow-sm backdrop-blur">
            ✦ Popular
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-full bg-purple-pale/70 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-purple/80">{product.category || 'Subscription'}</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">Payly curated</span>
        </div>

        <p className="mt-4 text-center font-display text-[1.8rem] font-semibold leading-none tracking-[-0.03em] text-ink transition-colors group-hover:text-purple">
          {product.name}
        </p>
        <p className="mt-2 line-clamp-2 text-center text-[12px] leading-5 text-ink-soft">{product.short_description}</p>

        <div className="mt-5 rounded-2xl border border-purple/10 bg-[linear-gradient(135deg,rgba(240,236,255,.75),rgba(255,255,255,.92),rgba(237,248,255,.9))] px-4 py-3 text-center">
          <p className="text-[10px] uppercase tracking-[0.18em] text-ink-soft">{hasOptions ? `${activeOptions.length} subscription ${activeOptions.length === 1 ? 'option' : 'options'}` : product.duration}</p>
          <p className="mt-1 text-[1.3rem] font-extrabold tracking-tight text-ink">{hasOptions && 'From '}{formatEGP(displayPrice)}</p>
        </div>

        <div className="mt-4 flex items-center justify-center gap-4 text-[10px] font-semibold text-ink-soft">
          <span>EGP</span>
          <span className="h-1 w-1 rounded-full bg-purple/[0.35]" />
          <span>Manual verification</span>
        </div>

        <span className="btn-primary mt-5 w-full py-2.5 text-[11px]">
          Get subscription <span className="ml-1 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">→</span>
        </span>
      </div>
    </Link>
  );
}
