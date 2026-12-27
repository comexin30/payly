import Link from 'next/link';
import { SiteSettings } from '@/lib/types';
import { PaylyWordmark } from '@/components/PaylyWordmark';

export function Footer({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="mt-16 border-t border-white/10 bg-ink text-white">
      <div className="container-page py-14">
        <div className="grid gap-6 border-b border-white/10 pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-white sm:text-4xl">
              App subscriptions, settled cleanly in EGP.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/65">
              Select a plan, transfer locally via InstaPay or Telda, and follow human verification and delivery from one order screen.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link href="/services" className="btn-primary">
              Browse subscriptions
            </Link>
            <Link
              href="/orders"
              className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.12]"
            >
              Track an order
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-10 sm:grid-cols-3">
          <div>
            <PaylyWordmark variant="light" className="h-7 w-auto" label={settings.brand_name} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/60">{settings.tagline}</p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/75">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-bright" aria-hidden="true" />
              EGP only — InstaPay &amp; Telda
            </div>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-white">Platform</p>
            <ul className="mt-4 space-y-2.5 text-white/60">
              <li><Link href="/services" className="transition hover:text-white">Subscriptions</Link></li>
              <li><Link href="/orders" className="transition hover:text-white">Track an order</Link></li>
              <li><Link href="/support" className="transition hover:text-white">Support</Link></li>
            </ul>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-white">Legal</p>
            <ul className="mt-4 space-y-2.5 text-white/60">
              <li><Link href="/legal/terms" className="transition hover:text-white">Terms of service</Link></li>
              <li><Link href="/legal/refund-policy" className="transition hover:text-white">Refund policy</Link></li>
              <li><Link href="/legal/privacy" className="transition hover:text-white">Privacy policy</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-6">
        <p className="container-page text-xs leading-relaxed text-white/45">
          {settings.brand_name} is an independent app-subscription fulfillment service. We are not
          affiliated with, endorsed by, or officially partnered with the brands referenced in
          our catalog unless explicitly stated on that product&apos;s page. All trademarks belong
          to their respective owners.
        </p>
      </div>
    </footer>
  );
}
