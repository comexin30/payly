import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';
import { getServerLocale } from '@/lib/i18n/server';
import { PRIVACY_POLICY_AR } from '@/lib/i18n/legalAr';

export const metadata = { title: 'Privacy policy' };

export default async function PrivacyPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  return (
    <LegalPage
      title={locale === 'ar' ? 'سياسة الخصوصية' : 'Privacy policy'}
      body={locale === 'ar' ? PRIVACY_POLICY_AR : settings.privacy_policy}
    />
  );
}
