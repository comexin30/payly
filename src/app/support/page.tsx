import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { SupportForm } from '@/components/SupportForm';
import { whatsappHref } from '@/lib/whatsapp';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  const settings = await getSettings();
  const wa = whatsappHref(settings.support_whatsapp, 'Hi Payly, I need help with an order or subscription.');

  return (
    <div className="container-page py-12 sm:py-14">
      <p className="section-kicker">Help desk</p>
      <h1 className="page-title mt-1.5">Support</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-ink-soft">
        Have a question about an order or a subscription? Use a configured channel below, or send us a message.
      </p>

      {(wa || settings.support_email) && (
        <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="card premium-card p-5">
              <p className="text-sm font-semibold text-ink">WhatsApp</p>
              <p className="mt-1.5 text-sm font-medium text-accent tabular">{settings.support_whatsapp}</p>
            </a>
          )}
          {settings.support_email && (
            <a href={`mailto:${settings.support_email}`} className="card premium-card p-5">
              <p className="text-sm font-semibold text-ink">Email</p>
              <p className="mt-1.5 break-all text-sm font-medium text-accent">{settings.support_email}</p>
            </a>
          )}
        </div>
      )}

      {!wa && !settings.support_email && (
        <div className="mt-8 max-w-lg rounded-xl border border-line bg-recessed/60 p-4 text-sm text-ink-soft">
          Direct contact channels are temporarily unavailable. You can still use the support form below.
        </div>
      )}

      <SupportForm />
      <p className="mt-8 text-sm text-ink-soft">
        Have your order number ready — you can find it on your{' '}
        <Link href="/orders" className="font-semibold text-accent hover:underline">order status page</Link>.
      </p>
    </div>
  );
}
