'use client';

import { useState } from 'react';

export function CatalogFiltersShell({
  activeCount,
  defaultOpenMobile = false,
  children,
}: {
  activeCount: number;
  defaultOpenMobile?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpenMobile);

  return (
    <aside className="premium-panel h-fit p-3 sm:p-4 lg:sticky lg:top-28">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="catalog-filters-panel"
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-purple/10 bg-[linear-gradient(135deg,rgba(240,236,255,.72),rgba(255,255,255,.94))] px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.16em] text-purple lg:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          Filters
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-purple px-1.5 text-[10px] font-bold tracking-normal text-white">
              {activeCount}
            </span>
          )}
        </span>
        <span className="text-[11px] font-semibold tracking-normal text-ink-soft">{open ? 'Hide' : 'Show'}</span>
      </button>

      <div id="catalog-filters-panel" className={`${open ? 'mt-3 block' : 'hidden'} lg:mt-0 lg:block`}>
        {children}
      </div>
    </aside>
  );
}
