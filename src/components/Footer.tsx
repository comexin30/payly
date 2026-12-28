import Link from 'next/link';
import { SiteSettings } from '@/lib/types';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { getServerLocale } from '@/lib/i18n/server';

export async function Footer({ settings }: { settings: SiteSettings }) {
  const locale = await getServerLocale();
  const isAr = locale === 'ar';

  return (
    <footer className="mt-16 border-t border-accent/15 bg-obsidian text-ink">
      <div className="container-page py-14">
        <div className="grid gap-6 border-b border-line pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
              {isAr
                ? 'اشتراكات، حسابات رقمية، وشحن ألعاب — مدفوعة بالجنيه.'
                : 'Digital subscriptions, accounts & top-ups — settled in EGP.'}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-ink-soft">
              {isAr
                ? 'اختار المنتج أو الباقة، حوّل محلياً بـ InstaPay أو Telda، وتابع المراجعة والتسليم من صفحة واحدة.'
                : 'Pick a product or option, transfer locally via InstaPay or Telda, and follow human verification and delivery from one order screen.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link href="/services" className="btn-primary">
              {isAr ? 'تصفح المنتجات' : 'Browse catalog'}
            </Link>
            <Link href="/orders" className="btn-secondary">
              {isAr ? 'تتبع طلبك' : 'Track an order'}
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-10 sm:grid-cols-3">
          <div>
            <PaylyWordmark variant="gold" className="h-7 w-auto" label={settings.brand_name} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-ink-soft">
              {isAr ? 'اشتراكات، حسابات رقمية، وشحن ألعاب بالجنيه — دفع يدوي عبر InstaPay أو Telda.' : settings.tagline}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-md border border-accent/25 bg-accent-pale px-3 py-1.5 text-xs font-medium text-accent-bright">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              {isAr ? 'بالجنيه بس — InstaPay و Telda' : 'EGP only — InstaPay & Telda'}
            </div>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-ink">{isAr ? 'المنصة' : 'Platform'}</p>
            <ul className="mt-4 space-y-2.5 text-ink-soft">
              <li><Link href="/services" className="transition hover:text-accent-bright">{isAr ? 'المتجر' : 'Store'}</Link></li>
              <li><Link href="/orders" className="transition hover:text-accent-bright">{isAr ? 'تتبع طلبك' : 'Track an order'}</Link></li>
              <li><Link href="/support" className="transition hover:text-accent-bright">{isAr ? 'الدعم' : 'Support'}</Link></li>
            </ul>
          </div>

          <div className="text-sm">
            <p className="font-semibold text-ink">{isAr ? 'قانوني' : 'Legal'}</p>
            <ul className="mt-4 space-y-2.5 text-ink-soft">
              <li><Link href="/legal/terms" className="transition hover:text-accent-bright">{isAr ? 'شروط الاستخدام' : 'Terms of service'}</Link></li>
              <li><Link href="/legal/refund-policy" className="transition hover:text-accent-bright">{isAr ? 'سياسة الاسترجاع' : 'Refund policy'}</Link></li>
              <li><Link href="/legal/privacy" className="transition hover:text-accent-bright">{isAr ? 'سياسة الخصوصية' : 'Privacy policy'}</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-line py-6">
        <p className="container-page text-xs leading-relaxed text-ink-muted">
          {isAr
            ? `${settings.brand_name} متجر رقمي مستقل بيوفر اشتراكات التطبيقات، الحسابات الرقمية، شحن الألعاب، وبطاقات الهدايا. إحنا مش تابعين أو معتمدين رسمياً من الشركات المذكورة في المتجر إلا لو مذكور بوضوح في صفحة المنتج. كل العلامات التجارية مملوكة لأصحابها.`
            : `${settings.brand_name} is an independent digital marketplace offering app subscriptions, digital accounts, in-game top-ups, and gift cards. We are not affiliated with, endorsed by, or officially partnered with the brands referenced in our catalog unless explicitly stated on that product's page. All trademarks belong to their respective owners.`}
        </p>
      </div>
    </footer>
  );
}
