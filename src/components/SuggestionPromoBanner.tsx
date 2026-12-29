'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';

export function SuggestionPromoBanner() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);

  // Never crowd the admin dashboard or payment confirmation pages.
  if (dismissed || pathname?.startsWith('/admin') || pathname?.startsWith('/checkout/confirm')) {
    return null;
  }

  function handleOpenSuggestion() {
    window.dispatchEvent(new CustomEvent('payly:open-chat', { detail: { view: 'request' } }));
  }

  return (
    <div
      role="region"
      aria-label={isAr ? 'مكافأة اقتراح منتج' : 'App suggestion reward'}
      className="relative z-40 border-b border-accent/25 bg-surface text-ink"
    >
      <div className="container-page flex min-h-10 items-center justify-between gap-2 py-2 text-xs sm:justify-center sm:gap-2.5 sm:pe-12">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:justify-center sm:gap-2.5">
          <span className="hidden shrink-0 items-center rounded-full border border-accent/35 bg-accent-pale px-2 py-0.5 text-[10px] font-semibold tracking-wider text-accent-bright sm:inline-flex">
            {isAr ? 'خصم 15%' : '15% OFF'}
          </span>
          <p className="min-w-0 text-start text-[11px] leading-snug text-ink/90 sm:text-center sm:text-xs">
            {isAr ? (
              <>
                اقترح تطبيق أو خدمة — وخد <span className="font-semibold text-ink">خصم 15%</span> بكود خاص لو اتقبلت
              </>
            ) : (
              <>
                Suggest an app or service — get <span className="font-semibold text-ink">15% off</span> with a private code if accepted
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleOpenSuggestion}
            aria-label={isAr ? 'افتح صندوق اقتراح تطبيق للحصول على خصم 15%' : 'Open suggestion box for 15% off'}
            className="group inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-accent/55 bg-accent/20 text-accent-bright transition hover:border-accent hover:bg-accent/30 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:h-8 sm:w-auto sm:px-3.5 sm:text-xs sm:font-semibold"
          >
            <span className="hidden sm:inline">{isAr ? 'اقترح' : 'Suggest'}</span>
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={isAr ? 'إخفاء شريط الاقتراح' : 'Dismiss suggestion banner'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-soft transition hover:bg-recessed hover:text-ink sm:absolute sm:end-3 sm:top-1/2 sm:h-7 sm:w-7 sm:-translate-y-1/2"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
