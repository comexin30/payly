import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';
import { getServerLocale } from '@/lib/i18n/server';
import { TERMS_AR } from '@/lib/i18n/legalAr';

export const metadata = { title: 'Terms of service' };

export default async function TermsPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  return (
    <LegalPage
      title={locale === 'ar' ? 'شروط الاستخدام' : 'Terms of service'}
      body={locale === 'ar' ? TERMS_AR : settings.terms}
    />
  );
}
