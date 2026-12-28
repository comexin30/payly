import Link from 'next/link';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = {
  title: 'Secure order tracking',
  robots: { index: false, follow: false },
};

export default async function LegacyOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const [{ orderNumber }, locale] = await Promise.all([params, getServerLocale()]);
  const isAr = locale === 'ar';

  return (
    <div className="container-page py-12 sm:py-16">
      <div className="card mx-auto max-w-xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-accent-pale text-accent">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" strokeLinecap="round" />
          </svg>
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
          {isAr ? 'استخدم التتبع الآمن للطلب' : 'Use secure order tracking'}
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          {isAr ? (
            <>حفاظاً على خصوصيتك، Payly مابقاش يقبل الإيميل في رابط الطلب. ابحث عن طلب رقم <strong className="font-semibold text-ink tabular">{orderNumber}</strong> من نموذج التتبع الآمن.</>
          ) : (
            <>For privacy, Payly no longer accepts customer emails in order URLs. Look up order <strong className="font-semibold text-ink tabular">{orderNumber}</strong> through the secure tracking form instead.</>
          )}
        </p>
        <Link href="/orders" className="btn-primary mt-6">
          {isAr ? 'تتبع طلبي' : 'Track my order'}
        </Link>
      </div>
    </div>
  );
}
