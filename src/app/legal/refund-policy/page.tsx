import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';
import { getServerLocale } from '@/lib/i18n/server';
import { REFUND_POLICY_AR } from '@/lib/i18n/legalAr';

export const metadata = { title: 'Refund policy' };

export default async function RefundPolicyPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  return (
    <LegalPage
      title={locale === 'ar' ? 'سياسة الاسترجاع' : 'Refund policy'}
      body={locale === 'ar' ? REFUND_POLICY_AR : settings.refund_policy}
    />
  );
}
