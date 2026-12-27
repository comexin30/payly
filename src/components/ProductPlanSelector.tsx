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
      <section className="premium-panel animate-rise overflow-hidden p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row">
          <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_top_left,rgba(124,77,255,.18),transparent_32%),linear-gradient(145deg,#f8f4ff_0%,#fdfdff_55%,#eef8ff_100%)] shadow-sm ring-1 ring-purple/10">
            {product.image_url ? <Image src={product.image_url} alt={product.name} fill sizes="112px" className="object-contain p-3" /> : <span className="flex h-full items-center justify-center text-4xl font-bold text-purple">{product.name.charAt(0)}</span>}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-purple-pale px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-purple">{product.category}</span>
              {reviewCount > 0 ? <span className="text-xs text-ink-soft">★ {reviewAverage.toFixed(1)} ({reviewCount} verified {reviewCount === 1 ? 'review' : 'reviews'})</span> : <span className="text-xs text-ink-soft">No reviews yet</span>}
            </div>
            <h1 className="mt-3 font-display text-[2.5rem] font-semibold leading-none tracking-[-0.035em] text-ink sm:text-[3rem]">{product.name}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-ink-soft">{product.short_description}</p>
          </div>
        </div>

        {variants.length > 0 && (
          <div className="mt-7 rounded-[28px] border border-purple/[0.15] bg-[linear-gradient(135deg,rgba(246,242,255,.92),rgba(255,255,255,.98),rgba(238,248,255,.94))] p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-purple/70">Choose your subscription</p>
                <h2 className="mt-1 font-display text-[1.9rem] font-semibold leading-none tracking-[-0.03em] text-ink">Select a plan</h2>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-purple shadow-sm">{variants.length} {variants.length === 1 ? 'option' : 'options'}</span>
            </div>
            <label className="mt-4 block text-xs font-bold text-ink-soft" htmlFor="subscription-option">Subscription option</label>
            <div className="relative mt-1">
              <select id="subscription-option" value={selected?.id ?? ''} onChange={(event) => setSelectedId(event.target.value)} className="input appearance-none pr-12 text-sm font-semibold text-ink">
                {variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name} — {formatEGP(variant.price_egp)}</option>)}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-purple">⌄</span>
            </div>
          </div>
        )}

        <div key={selected?.id ?? 'single'} className="animate-plan-change">
          {variants.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="rounded-xl bg-purple px-3 py-2 text-sm font-extrabold text-white shadow-sm">{details.planName}</span>
              <span className="text-sm font-extrabold text-purple">{formatEGP(details.price)}</span>
              <span className="text-xs text-ink-soft">{details.duration}</span>
            </div>
          )}
          {details.shortDescription && variants.length > 0 && <p className="mt-4 text-sm font-semibold leading-6 text-ink">{details.shortDescription}</p>}
          {details.description && <p className="mt-5 max-w-2xl whitespace-pre-line text-sm leading-7 text-ink-soft">{details.description}</p>}
          <div className="mt-7 border-t border-line pt-6">
            <p className="font-display text-[1.75rem] font-semibold leading-none tracking-[-0.03em] text-ink">What you receive</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">{included.map((item, index) => <li key={`${item}-${index}`} className="flex gap-2 text-sm text-ink-soft"><span className="font-bold text-purple">✓</span>{item}</li>)}</ul>
          </div>
          <dl className="mt-7 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-3">
            <div className="rounded-2xl bg-paper-dim/[0.55] p-4"><dt className="text-xs uppercase tracking-[0.14em] text-ink-soft">Duration</dt><dd className="mt-1 font-semibold text-ink">{details.duration}</dd></div>
            <div className="rounded-2xl bg-paper-dim/[0.55] p-4"><dt className="text-xs uppercase tracking-[0.14em] text-ink-soft">Fulfillment</dt><dd className="mt-1 font-semibold text-ink">{details.fulfillmentTime}</dd></div>
            <div className="rounded-2xl bg-paper-dim/[0.55] p-4"><dt className="text-xs uppercase tracking-[0.14em] text-ink-soft">Payment</dt><dd className="mt-1 font-semibold text-ink">InstaPay or Telda · EGP</dd></div>
          </dl>
          {details.conditions && <div className="mt-6 rounded-2xl border border-line bg-paper-dim/[0.55] p-4"><p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-soft">Conditions</p><p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink-soft">{details.conditions}</p></div>}
        </div>
      </section>

      <aside className="premium-panel animate-rise-delay-1 h-fit overflow-hidden p-0 lg:sticky lg:top-28">
        <div className="bg-[linear-gradient(135deg,#411ca8_0%,#5b2be0_45%,#6d49e8_100%)] p-6 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/[0.65]">Selected subscription</p>
          <p className="mt-2 font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] text-white">{details.planName}</p>
          <p className="mt-2 text-sm text-white/70">{details.duration}</p>
          <p className="mt-5 text-4xl font-extrabold tracking-tight">{formatEGP(details.price)}</p>
        </div>
        <div className="p-6">
          <Link href={checkoutHref} className="btn-primary w-full">Get this subscription</Link>
          <ul className="mt-5 space-y-3 border-t border-line pt-5 text-xs text-ink-soft">
            <li className="flex gap-2"><span className="font-bold text-purple">✓</span>Exact selected-plan price in EGP</li>
            <li className="flex gap-2"><span className="font-bold text-purple">✓</span>Manual InstaPay/Telda verification</li>
            <li className="flex gap-2"><span className="font-bold text-purple">✓</span>Order tracking and support</li>
          </ul>
          <p className="mt-5 text-[10px] leading-4 text-ink-soft">Payly does not automatically charge a card or convert EGP to another currency.</p>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-purple/15 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(33,22,87,0.10)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-ink-soft">{details.planName}</p>
            <p className="text-lg font-extrabold leading-tight text-ink">{formatEGP(details.price)}</p>
          </div>
          <Link href={checkoutHref} className="btn-primary shrink-0 px-5 py-3 text-xs">
            Get subscription <span className="ml-1" aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
