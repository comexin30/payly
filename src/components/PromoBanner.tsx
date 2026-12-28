'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PublicPromo } from '@/lib/coupons';
import { formatEGP } from '@/lib/format';
import { useLocale } from '@/components/LocaleProvider';

export function PromoBanner({ promo }: { promo: PublicPromo }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Never crowd the admin dashboard or payment confirmation pages.
  if (dismissed || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/confirm')) {
    return null;
  }

  const discountLabel =
    promo.discountType === 'percent'
      ? isAr
        ? `خصم ${promo.discountValue}% على أول طلب ليك`
        : `${promo.discountValue}% off your first order`
      : isAr
      ? `خصم ${formatEGP(promo.discountValue, 'ar')} على أول طلب ليك`
      : `${formatEGP(promo.discountValue)} off your first order`;

  const limitLabel =
    promo.maxRedemptions != null && promo.remainingRedemptions != null
      ? isAr
        ? `باقي ${promo.remainingRedemptions} من ${promo.maxRedemptions}`
        : `${promo.remainingRedemptions} of ${promo.maxRedemptions} spots left`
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
      aria-label={isAr ? 'عرض الإطلاق' : 'Launch promotion'}
      className="relative z-50 border-b border-accent/20 bg-obsidian text-ink"
    >
      <div className="container-page flex min-h-10 items-center justify-center gap-2 py-2 pe-10 text-center text-xs sm:gap-3">
        <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        <p className="leading-snug text-ink/90">
          <span className="font-semibold text-ink">{discountLabel}</span>
          {limitLabel && <span className="hidden text-ink-soft tabular sm:inline"> — {limitLabel}</span>}
          <span className="mx-1.5 text-ink-muted">|</span>
          <span className="text-ink-soft">{isAr ? 'الكود' : 'Code'}</span>
        </p>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-accent/30 bg-accent-pale px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-accent-bright tabular transition hover:border-accent/55"
          aria-label={isAr ? `نسخ كود الخصم ${promo.code}` : `Copy promo code ${promo.code}`}
        >
          <span>{promo.code}</span>
          <span className="text-[10px] font-medium text-accent">
            {copied ? (isAr ? 'اتنسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={isAr ? 'إخفاء شريط العرض' : 'Dismiss promotion banner'}
          className="absolute end-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-soft transition hover:bg-recessed hover:text-ink"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
