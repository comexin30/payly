'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PublicPromo } from '@/lib/coupons';
import { formatEGP } from '@/lib/format';
import { useLocale } from '@/components/LocaleProvider';

export function PromoBanner({ promo: initialPromo }: { promo: PublicPromo }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const pathname = usePathname();
  const [promo, setPromo] = useState<PublicPromo | null>(initialPromo);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Refresh remaining redemption count whenever the user navigates or an order
  // using a coupon finishes, so the "X of 10 remaining" counter stays live.
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const res = await fetch('/api/promo', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { promo?: PublicPromo | null };
        if (!cancelled && 'promo' in data) {
          setPromo(data.promo ?? null);
        }
      } catch {
        // Keep last known promo state on transient network error.
      }
    }

    refresh();
    window.addEventListener('payly:promo-updated', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('payly:promo-updated', refresh);
    };
  }, [pathname]);

  // Never crowd the admin dashboard or payment confirmation pages, and hide
  // automatically once all redemptions are claimed or the coupon is inactive.
  if (
    !promo ||
    dismissed ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/checkout/confirm')
  ) {
    return null;
  }

  const discountLabel =
    promo.discountType === 'percent'
      ? isAr
        ? `خصم ${promo.discountValue}% على أول طلب`
        : `${promo.discountValue}% off first order`
      : isAr
      ? `خصم ${formatEGP(promo.discountValue, 'ar')} على أول طلب`
      : `${formatEGP(promo.discountValue)} off first order`;

  const remainingLabel =
    promo.maxRedemptions != null && promo.remainingRedemptions != null
      ? isAr
        ? `باقي ${promo.remainingRedemptions} من ${promo.maxRedemptions}`
        : `${promo.remainingRedemptions} of ${promo.maxRedemptions} remaining`
      : null;

  async function handleCopy() {
    if (!promo) return;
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
      <div className="container-page flex min-h-10 items-center justify-between gap-2 py-1.5 text-xs sm:justify-center sm:gap-2.5 sm:pe-12">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:flex-initial">
          <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
          <span className="font-semibold leading-snug text-ink">{discountLabel}</span>
          {remainingLabel && (
            <span
              className="inline-flex shrink-0 items-center rounded-full border border-accent/35 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-bright tabular sm:text-[11px]"
              aria-live="polite"
            >
              {remainingLabel}
            </span>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-accent/30 bg-accent-pale px-2 py-0.5 text-[11px] font-semibold tracking-wider text-accent-bright tabular transition hover:border-accent/55"
            aria-label={isAr ? `نسخ كود الخصم ${promo.code}` : `Copy promo code ${promo.code}`}
          >
            <span>{promo.code}</span>
            <span className="text-[10px] font-medium text-accent">
              {copied ? (isAr ? 'اتنسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={isAr ? 'إخفاء شريط العرض' : 'Dismiss promotion banner'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-soft transition hover:bg-recessed hover:text-ink sm:absolute sm:end-3 sm:top-1/2 sm:-translate-y-1/2"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
