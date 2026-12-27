import Link from 'next/link';
import { SiteSettings } from '@/lib/types';
import { PaylyWordmark } from '@/components/PaylyWordmark';

export function Footer({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="mt-16 border-t border-accent/15 bg-obsidian text-ink">
      <div className="container-page py-14">
        <div className="grid gap-6 border-b border-line pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
              App subscriptions, settled cleanly in EGP.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-ink-soft">
              Select a plan, transfer locally via InstaPay or Telda, and follow human verification and delivery from one order screen.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link href="/services" className="btn-primary">
              Browse subscriptions
            </Link>
            <Link href="/orders" className="btn-secondary">
              Track an order
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-10 sm:grid-cols-3">
          <div>
            <PaylyWordmark variant="gold" className="h-7 w-auto" label={settings.brand_name} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-ink-soft">{settings.tagline}</p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-md border border-accent/25 bg-accent-pale px-3 py-1.5 text-xs font-medium text-accent-bright">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              EGP only — InstaPay &amp; Telda
            </div>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-ink">Platform</p>
            <ul className="mt-4 space-y-2.5 text-ink-soft">
              <li><Link href="/services" className="transition hover:text-accent-bright">Subscriptions</Link></li>
              <li><Link href="/orders" className="transition hover:text-accent-bright">Track an order</Link></li>
              <li><Link href="/support" className="transition hover:text-accent-bright">Support</Link></li>
            </ul>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-ink">Legal</p>
            <ul className="mt-4 space-y-2.5 text-ink-soft">
              <li><Link href="/legal/terms" className="transition hover:text-accent-bright">Terms of service</Link></li>
              <li><Link href="/legal/refund-policy" className="transition hover:text-accent-bright">Refund policy</Link></li>
              <li><Link href="/legal/privacy" className="transition hover:text-accent-bright">Privacy policy</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-line py-6">
        <p className="container-page text-xs leading-relaxed text-ink-muted">
          {settings.brand_name} is an independent app-subscription fulfillment service. We are not
          affiliated with, endorsed by, or officially partnered with the brands referenced in
          our catalog unless explicitly stated on that product&apos;s page. All trademarks belong
          to their respective owners.
        </p>
      </div>
    </footer>
  );
}
