import type { Metadata } from 'next';
import { AccountSettingsForm } from '@/components/account/AccountSettingsForm';

export const metadata: Metadata = { title: 'Account settings', robots: { index: false, follow: false } };
export default function AccountSettingsPage() { return <AccountSettingsForm />; }
