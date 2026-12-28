export type Locale = 'en' | 'ar';

export const LOCALE_COOKIE = 'payly_lang';

export function normalizeLocale(value?: string | null): Locale {
  return value === 'ar' ? 'ar' : 'en';
}
