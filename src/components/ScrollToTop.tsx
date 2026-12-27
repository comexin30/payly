'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** Reset scroll to the top on every route change (hash links are left alone). */
export function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  return null;
}
