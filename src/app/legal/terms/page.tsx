import { getSettings } from '@/lib/settings';
import { LegalPage } from '@/components/LegalPage';

export const metadata = { title: 'Terms of service' };

export default async function TermsPage() {
  const settings = await getSettings();
  return <LegalPage title="Terms of service" body={settings.terms} />;
}
