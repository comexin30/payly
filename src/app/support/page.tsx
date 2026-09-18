import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { SupportForm } from '@/components/SupportForm';
import { whatsappHref } from '@/lib/whatsapp';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  const settings = await getSettings();
  const wa = whatsappHref(settings.support_whatsapp, 'Hi Payly, I need help with an order or subscription.');

  return (
    <div className="container-page py-14">
      <h1 className="page-title">Support</h1>
      <p className="mt-3 max-w-lg text-sm text-ink-soft">Have a question about an order or a subscription? Use a configured channel below, or send us a message.</p>

      {(wa || settings.support_email) && <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="card p-6 transition hover:-translate-y-0.5 hover:border-purple/30 hover:shadow-md"><p className="font-medium text-ink">WhatsApp</p><p className="mt-2 text-sm text-purple">{settings.support_whatsapp} ↗</p></a>}
        {settings.support_email && <a href={`mailto:${settings.support_email}`} className="card p-6 transition hover:-translate-y-0.5 hover:border-purple/30 hover:shadow-md"><p className="font-medium text-ink">Email</p><p className="mt-2 break-all text-sm text-purple">{settings.support_email}</p></a>}
      </div>}

      {!wa && !settings.support_email && <div className="mt-8 rounded-xl border border-line bg-paper-dim/60 p-4 text-sm text-ink-soft">Direct contact channels are temporarily unavailable. You can still use the support form below.</div>}
      <SupportForm />
      <p className="mt-8 text-sm text-ink-soft">Have your order number ready — you can find it on your <Link href="/orders" className="font-semibold text-purple hover:underline">order status page</Link>.</p>
    </div>
  );
}
