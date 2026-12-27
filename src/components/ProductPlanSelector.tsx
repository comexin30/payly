'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Product } from '@/lib/types';
import { formatEGP } from '@/lib/format';

function splitItems(value: string) {
  return value.split(/\n|•|;/).map((item) => item.trim()).filter(Boolean);
}

export function ProductPlanSelector({ product, reviewAverage, reviewCount }: { product: Product; reviewAverage: number; reviewCount: number }) {
  const variants = useMemo(
    () => (product.variants ?? []).filter((variant) => variant.active).sort((a, b) => a.display_position - b.display_position || a.price_egp - b.price_egp),
    [product.variants]
  );
  const [selectedId, setSelectedId] = useState(variants[0]?.id ?? '');
  const selected = variants.find((variant) => variant.id === selectedId) ?? variants[0] ?? null;

  const details = selected ? {
    planName: selected.name,
    shortDescription: selected.short_description || product.short_description,
    description: selected.description || product.description,
    duration: selected.duration || product.duration,
    price: Number(selected.price_egp),
    fulfillmentTime: selected.fulfillment_time || product.fulfillment_time,
    whatYouReceive: selected.what_you_receive || product.what_you_receive,
    conditions: selected.conditions || product.conditions,
  } : {
    planName: product.name,
    shortDescription: product.short_description,
    description: product.description,
    duration: product.duration,
    price: Number(product.price_egp),
    fulfillmentTime: product.fulfillment_time,
    whatYouReceive: product.what_you_receive,
    conditions: product.conditions,
  };

  const included = details.whatYouReceive ? splitItems(details.whatYouReceive) : ['Subscription fulfillment after manual payment verification'];
  const checkoutHref = selected ? `/checkout/${product.slug}?variant=${encodeURIComponent(selected.id)}` : `/checkout/${product.slug}`;

  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="card animate-rise p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-[#F5F2EB]">
            {product.image_url ? (
              <Image src={product.image_url} alt={product.name} fill sizes="96px" className="object-contain p-3" />
            ) : (
              <span className="flex h-full items-center justify-center font-display text-4xl font-semibold text-[#0B0C0E]">
                {product.name.charAt(0)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-accent-pale px-2.5 py-1 text-xs font-semibold text-accent-ink">
                {product.category}
              </span>
              {reviewCount > 0 ? (
                <span className="text-xs text-ink-soft tabular">
                  <span className="text-gold">★</span> {reviewAverage.toFixed(1)} ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              ) : (
                <span className="text-xs text-ink-muted">No reviews yet</span>
              )}
            </div>
            <h1 className="mt-3 font-display text-[2.25rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.75rem]">
              {product.name}
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-6 text-ink-soft">{product.short_description}</p>
          </div>
        </div>

        {variants.length > 0 && (
          <div className="mt-7 rounded-xl border border-line-strong bg-recessed/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">Select a plan</h2>
                <p className="mt-0.5 text-xs text-ink-soft">Price and delivery details update for the chosen option.</p>
              </div>
              <span className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft tabular">
                {variants.length} {variants.length === 1 ? 'option' : 'options'}
              </span>
            </div>
            <label className="sr-only" htmlFor="subscription-option">Subscription option</label>
            <div className="relative mt-3">
              <select
                id="subscription-option"
                value={selected?.id ?? ''}
                onChange={(event) => setSelectedId(event.target.value)}
                className="input appearance-none pr-10 text-sm font-semibold text-ink tabular"
              >
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name} — {formatEGP(variant.price_egp)}
                  </option>
                ))}
              </select>
              <svg viewBox="0 0 16 16" aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        )}

        <div key={selected?.id ?? 'single'} className="animate-plan-change">
          {variants.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="rounded-md border border-accent/30 bg-accent-pale px-3 py-1.5 text-xs font-semibold text-accent-bright">{details.planName}</span>
              <span className="text-sm font-bold text-accent tabular">{formatEGP(details.price)}</span>
              <span className="text-xs text-ink-soft">{details.duration}</span>
            </div>
          )}
          {details.shortDescription && variants.length > 0 && (
            <p className="mt-4 text-sm font-semibold leading-6 text-ink">{details.shortDescription}</p>
          )}
          {details.description && (
            <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-7 text-ink-soft">{details.description}</p>
          )}

          <div className="mt-7 border-t border-line pt-6">
            <p className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">What you receive</p>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {included.map((item, index) => (
                <li key={`${item}-${index}`} className="flex gap-2.5 text-sm leading-6 text-ink-soft">
                  <svg viewBox="0 0 16 16" className="mt-1 h-4 w-4 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M3.2 8.4 6.4 11.6 12.8 4.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <dl className="mt-7 grid gap-3 border-t border-line pt-6 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">Duration</dt>
              <dd className="mt-1 font-semibold text-ink">{details.duration}</dd>
            </div>
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">Fulfillment</dt>
              <dd className="mt-1 font-semibold text-ink">{details.fulfillmentTime}</dd>
            </div>
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">Payment</dt>
              <dd className="mt-1 font-semibold text-ink">InstaPay or Telda (EGP)</dd>
            </div>
          </dl>

          {details.conditions && (
            <div className="mt-6 rounded-xl border border-line bg-recessed/40 p-4">
              <p className="text-xs font-semibold text-ink">Conditions</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-ink-soft">{details.conditions}</p>
            </div>
          )}
        </div>
      </section>

      <aside className="vault-panel animate-rise-delay-1 h-fit overflow-hidden rounded-2xl text-ink lg:sticky lg:top-24">
        <div className="border-b border-line p-6">
          <p className="text-xs font-medium text-accent">Order summary</p>
          <p className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
            {details.planName}
          </p>
          <p className="mt-1 text-sm text-ink-soft">{details.duration}</p>
          <p className="mt-5 text-4xl font-bold tracking-tight text-accent-bright tabular">{formatEGP(details.price)}</p>
        </div>
        <div className="p-6">
          <Link href={checkoutHref} className="btn-primary w-full py-3">
            Continue to checkout
          </Link>
          <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-xs text-ink-soft">
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>Exact selected-plan price in EGP</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>Manual InstaPay or Telda verification</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>Live order tracking and support</span>
            </li>
          </ul>
          <p className="mt-5 text-[11px] leading-4 text-ink-muted">
            Payly does not automatically charge a card or convert EGP to another currency.
          </p>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-obsidian/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-ink-soft">{details.planName}</p>
            <p className="text-lg font-bold leading-tight text-ink tabular">{formatEGP(details.price)}</p>
          </div>
          <Link href={checkoutHref} className="btn-primary shrink-0 px-5 py-2.5 text-xs">
            Continue
          </Link>
        </div>
      </div>
    </div>
  );
}
