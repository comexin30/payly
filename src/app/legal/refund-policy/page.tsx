import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';

export const metadata = { title: 'Refund policy' };

export default async function RefundPolicyPage() {
  const settings = await getSettings();
  return <LegalPage title="Refund policy" body={settings.refund_policy} />;
}
