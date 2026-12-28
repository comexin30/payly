import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Privacy policy' };

export default async function PrivacyPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  return <LegalPage title={locale === 'ar' ? 'سياسة الخصوصية' : 'Privacy policy'} body={settings.privacy_policy} />;
}
