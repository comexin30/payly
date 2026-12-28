'use client';

import { useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';

export function CatalogFiltersShell({
  activeCount,
  defaultOpenMobile = false,
  children,
}: {
  activeCount: number;
  defaultOpenMobile?: boolean;
  children: React.ReactNode;
}) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [open, setOpen] = useState(defaultOpenMobile);

  return (
    <aside className="card h-fit p-4 lg:sticky lg:top-24">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="catalog-filters-panel"
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-recessed/50 px-3.5 py-2.5 text-start text-xs font-semibold text-ink lg:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          {isAr ? 'الفلاتر' : 'Filters'}
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-accent px-1.5 text-[10px] font-semibold text-on-accent tabular">
              {activeCount}
            </span>
          )}
        </span>
        <span className="text-[11px] font-medium text-ink-soft">
          {open ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'عرض' : 'Show')}
        </span>
      </button>

      <div id="catalog-filters-panel" className={`${open ? 'mt-4 block' : 'hidden'} lg:mt-0 lg:block`}>
        {children}
      </div>
    </aside>
  );
}
