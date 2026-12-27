'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PublicPromo } from '@/lib/coupons';
import { formatEGP } from '@/lib/format';

export function PromoBanner({ promo }: { promo: PublicPromo }) {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Never crowd the admin dashboard or payment confirmation pages.
  if (dismissed || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/confirm')) {
    return null;
  }

  const discountLabel =
    promo.discountType === 'percent'
      ? `${promo.discountValue}% off your first order`
      : `${formatEGP(promo.discountValue)} off your first order`;

  const limitLabel =
    promo.maxRedemptions != null && promo.remainingRedemptions != null
      ? `${promo.remainingRedemptions} of ${promo.maxRedemptions} spots left`
      : null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(promo.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked — code remains clearly readable for manual entry.
    }
  }

  return (
    <div
      role="region"
      aria-label="Launch promotion"
      className="relative z-50 bg-[linear-gradient(90deg,#2d117c_0%,#5b2be0_52%,#2878d8_100%)] text-white"
    >
      <div className="container-page flex min-h-10 items-center justify-center gap-2 py-2 pr-10 text-center text-xs sm:gap-3">
        <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-[#ffd166]" aria-hidden="true" />
        <p className="leading-snug text-white/95">
          <span className="font-semibold">{discountLabel}</span>
          {limitLabel && <span className="hidden text-white/75 sm:inline"> · {limitLabel}</span>}
          <span className="mx-1.5 text-white/50">—</span>
          <span>Use code</span>
        </p>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider text-white transition hover:bg-white/25"
          aria-label={`Copy promo code ${promo.code}`}
        >
          <span>{promo.code}</span>
          <span className="text-[10px] font-semibold text-[#ffe699]">{copied ? 'Copied' : 'Copy'}</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss promotion banner"
          className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/70 transition hover:bg-white/15 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
