import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Refund policy' };

export default async function RefundPolicyPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  return <LegalPage title={locale === 'ar' ? 'سياسة الاسترجاع' : 'Refund policy'} body={settings.refund_policy} />;
}
