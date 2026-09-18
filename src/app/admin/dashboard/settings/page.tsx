import { SettingsForm } from '@/components/admin/SettingsForm';

export const metadata = { title: 'Settings', robots: { index: false, follow: false } };

export default function AdminSettingsPage() {
  return (
    <div>
      <h1 className="font-display text-2xl italic text-ink">Settings</h1>
      <p className="mt-2 text-sm text-ink-soft">
        These values are stored in the database and used across the site — nothing here is
        hard-coded in the app.
      </p>
      <SettingsForm />
    </div>
  );
}
