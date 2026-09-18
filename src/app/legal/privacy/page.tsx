import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';

export const metadata = { title: 'Privacy policy' };

export default async function PrivacyPolicyPage() {
  const settings = await getSettings();
  return <LegalPage title="Privacy policy" body={settings.privacy_policy} />;
}
