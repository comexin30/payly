import Link from 'next/link';
import { getServerLocale } from '@/lib/i18n/server';

export default async function NotFound() {
  const locale = await getServerLocale();
  const isAr = locale === 'ar';

  return (
    <div className="container-page flex min-h-[65vh] items-center justify-center py-16 text-center">
      <div className="card max-w-lg p-8 sm:p-10">
        <p className="text-xs font-semibold text-accent tabular">404</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink">
          {isAr ? 'الصفحة مش موجودة' : 'Page not found'}
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          {isAr
            ? 'ممكن تكون الصفحة اتنقلت أو الرابط فيه غلطة.'
            : 'The page may have moved or the link may be incorrect.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">
            {isAr ? 'الرجوع للرئيسية' : 'Go home'}
          </Link>
          <Link href="/services" className="btn-secondary">
            {isAr ? 'تصفح الاشتراكات' : 'Browse subscriptions'}
          </Link>
        </div>
      </div>
    </div>
  );
}
