import Image from 'next/image';
import Link from 'next/link';
import { SiteSettings } from '@/lib/types';

export function Footer({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="relative mt-14 overflow-hidden border-t border-white/[0.12] bg-[linear-gradient(135deg,#151126,#211449_38%,#35158f_100%)] text-white">
      <div className="ambient-orb -right-24 -top-24 h-72 w-72 bg-[#7c4dff]/[0.12] blur-3xl" />
      <div className="ambient-orb bottom-[-120px] left-8 h-72 w-72 bg-[#53c9ff]/10 blur-3xl animation-delay-2" />

      <div className="container-page relative py-14">
        <div className="section-shell mb-10 border-white/10 bg-white/5 p-6 text-white/90 backdrop-blur xl:p-8">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/[0.55]">Built for premium local checkout</p>
              <h2 className="mt-2 font-display text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">Trusted app subscriptions, paid your way in EGP.</h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70">Browse subscriptions, pay manually using InstaPay or Telda, and track every step from payment review to fulfillment inside one clean Payly flow.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
              <Link href="/services" className="btn-primary">Browse subscriptions</Link>
              <Link href="/orders" className="btn-secondary border-white/[0.15] bg-white/[0.08] text-white hover:bg-white/[0.12] hover:text-white">Track an order</Link>
            </div>
          </div>
        </div>

        <div className="grid gap-10 sm:grid-cols-3">
          <div>
            <div className="relative h-12 w-[160px] overflow-hidden rounded-xl ring-1 ring-white/10 shadow-[0_8px_22px_rgba(13,10,42,.18)]">
              <Image src="/payly-brand-logo.png" alt={settings.brand_name} fill className="object-cover" sizes="160px" />
            </div>
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/[0.65]">{settings.tagline}</p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-semibold text-white/70">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald" /> EGP · InstaPay · Telda
            </div>
          </div>

          <div className="text-sm">
            <p className="font-bold text-white">Company</p>
            <ul className="mt-4 space-y-2.5 text-white/60">
              <li><Link href="/services" className="transition hover:text-white">Subscriptions</Link></li>
              <li><Link href="/orders" className="transition hover:text-white">Track an order</Link></li>
              <li><Link href="/support" className="transition hover:text-white">Support</Link></li>
            </ul>
          </div>

          <div className="text-sm">
            <p className="font-bold text-white">Legal</p>
            <ul className="mt-4 space-y-2.5 text-white/60">
              <li><Link href="/legal/terms" className="transition hover:text-white">Terms of service</Link></li>
              <li><Link href="/legal/refund-policy" className="transition hover:text-white">Refund policy</Link></li>
              <li><Link href="/legal/privacy" className="transition hover:text-white">Privacy policy</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 py-6">
        <p className="container-page text-xs leading-relaxed text-white/[0.45]">
          {settings.brand_name} is an independent app-subscription fulfillment service. We are not
          affiliated with, endorsed by, or officially partnered with the brands referenced in
          our catalog unless explicitly stated on that product&apos;s page. All trademarks belong
          to their respective owners.
        </p>
      </div>
    </footer>
  );
}
