'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LOCALE_COOKIE, Locale } from '@/lib/i18n/types';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  isRtl: boolean;
  isAdmin: boolean;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'en',
  setLocale: () => {},
  isRtl: false,
  isAdmin: false,
});

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = Boolean(pathname?.startsWith('/admin'));
  const effectiveLocale: Locale = isAdmin ? 'en' : locale;

  useEffect(() => {
    document.documentElement.lang = effectiveLocale;
    document.documentElement.dir = effectiveLocale === 'ar' ? 'rtl' : 'ltr';
  }, [effectiveLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
      setLocaleState(next);
      if (!isAdmin) {
        document.documentElement.lang = next;
        document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
      }
      router.refresh();
    },
    [isAdmin, router]
  );

  return (
    <LocaleContext.Provider
      value={{
        locale: effectiveLocale,
        setLocale,
        isRtl: effectiveLocale === 'ar',
        isAdmin,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
