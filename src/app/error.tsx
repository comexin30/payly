'use client';

import { useLocale } from '@/components/LocaleProvider';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16 text-center">
      <div className="card max-w-lg p-8 sm:p-10">
        <p className="text-xs font-semibold text-danger">{isAr ? 'حصلت مشكلة' : 'Something went wrong'}</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">
          {isAr ? 'مقدرناش نحمّل الصفحة دي' : "We couldn't load this page"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          {isAr
            ? 'طلبك أو دفعتك ماتغيروش بسبب المشكلة دي. جرب تاني، ولو فضلت شغالة كلّم الدعم.'
            : 'Your order or payment was not changed by this screen error. Try again, and contact support if it keeps happening.'}
        </p>
        <button type="button" onClick={reset} className="btn-primary mt-6">
          {isAr ? 'جرب تاني' : 'Try again'}
        </button>
      </div>
    </div>
  );
}
