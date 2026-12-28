import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE, Locale, normalizeLocale } from './types';

export async function getServerLocale(): Promise<Locale> {
  const headerStore = await headers();
  const pathname = headerStore.get('x-pathname') ?? '';
  if (pathname.startsWith('/admin')) return 'en';

  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
}
