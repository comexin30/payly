'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Product } from '@/lib/types';
import { ProductCard } from '@/components/ProductCard';
import { useLocale } from '@/components/LocaleProvider';
import { translateCategory } from '@/lib/i18n/messages';

const CATEGORY_TABS = [
  { id: 'all', en: 'All', ar: 'الكل' },
  { id: 'AI & Productivity', en: 'AI & Productivity', ar: translateCategory('AI & Productivity', 'ar') },
  { id: 'Design & Creative', en: 'Design & Creative', ar: translateCategory('Design & Creative', 'ar') },
  { id: 'Music & Audio', en: 'Music & Audio', ar: translateCategory('Music & Audio', 'ar') },
  { id: 'Entertainment', en: 'Entertainment', ar: translateCategory('Entertainment', 'ar') },
  { id: 'Games', en: 'Games', ar: translateCategory('Games', 'ar') },
  { id: 'Learning', en: 'Learning', ar: translateCategory('Learning', 'ar') },
] as const;

type TabId = (typeof CATEGORY_TABS)[number]['id'];

export function HomeCatalogSection({
  products,
  whatsappRequestHref,
}: {
  products: Product[];
  whatsappRequestHref: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [activeTab, setActiveTab] = useState<TabId>('all');

  const filteredProducts = useMemo(() => {
    if (activeTab === 'all') return products;
    const targetCategory = activeTab === 'Learning' ? 'Education' : activeTab;
    return products.filter((product) => product.category === targetCategory);
  }, [products, activeTab]);

  return (
    <section id="catalog" className="container-page py-14 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="section-kicker">{isAr ? 'الكتالوج المتاح' : 'Available catalog'}</p>
          <h2 className="section-title mt-1.5">
            {isAr ? 'اشتراكات مسعّرة بالجنيه المصري' : 'Subscriptions priced in EGP'}
          </h2>
          <p className="mt-2 text-sm text-ink-soft">
            {isAr
              ? 'اختار القسم، شوف الباقة المناسبة، وادفع محلياً بـ InstaPay أو Telda.'
              : 'Filter by category, pick your plan, and settle locally via InstaPay or Telda.'}
          </p>
        </div>
        <Link
          href="/services"
          className="text-sm font-semibold text-accent transition hover:text-accent-bright hover:underline"
        >
          {isAr ? 'عرض كل الاشتراكات' : 'View full catalog'}
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={isAr ? 'تصفية الاشتراكات حسب القسم' : 'Filter subscriptions by category'}
          className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-accent font-semibold text-on-accent shadow-sm'
                    : 'text-ink-soft hover:bg-recessed hover:text-ink'
                }`}
              >
                {isAr ? tab.ar : tab.en}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-ink-muted tabular">
          {filteredProducts.length}{' '}
          {isAr
            ? filteredProducts.length === 1
              ? 'اشتراك'
              : 'اشتراكات'
            : filteredProducts.length === 1
            ? 'subscription'
            : 'subscriptions'}
        </p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filteredProducts.map((product) => (
          <ProductCard key={product.id} product={product} locale={locale} />
        ))}

        {whatsappRequestHref ? (
          <a
            href={whatsappRequestHref}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex min-h-[320px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-accent/35 bg-surface/60 p-6 text-center transition hover:border-accent/70 hover:bg-recessed/70"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent/35 bg-accent-pale text-2xl font-light text-accent-bright transition group-hover:scale-105 group-hover:border-accent">
              +
            </span>
            <h3 className="mt-4 font-display text-xl font-semibold text-ink">
              {isAr ? 'اطلب تطبيق' : 'Request an App'}
            </h3>
            <p className="mt-2 max-w-[24ch] text-sm leading-6 text-ink-soft">
              {isAr
                ? 'مش لاقي التطبيق اللي بتدور عليه؟ اطلبه على واتساب.'
                : "Don't see your app? Request it on WhatsApp."}
            </p>
            <span className="mt-5 inline-flex items-center rounded-lg border border-accent/35 bg-accent-pale px-4 py-2 text-xs font-semibold text-accent-bright transition group-hover:bg-accent group-hover:text-on-accent">
              {isAr ? 'اطلب على واتساب' : 'Request on WhatsApp'}
            </span>
          </a>
        ) : (
          <Link
            href="/support"
            className="group flex min-h-[320px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-accent/35 bg-surface/60 p-6 text-center transition hover:border-accent/70 hover:bg-recessed/70"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent/35 bg-accent-pale text-2xl font-light text-accent-bright transition group-hover:scale-105 group-hover:border-accent">
              +
            </span>
            <h3 className="mt-4 font-display text-xl font-semibold text-ink">
              {isAr ? 'اطلب تطبيق' : 'Request an App'}
            </h3>
            <p className="mt-2 max-w-[24ch] text-sm leading-6 text-ink-soft">
              {isAr
                ? 'مش لاقي التطبيق اللي بتدور عليه؟ ابعتلنا وهنوفرهولك.'
                : "Don't see your app? Message our team to request it."}
            </p>
            <span className="mt-5 inline-flex items-center rounded-lg border border-accent/35 bg-accent-pale px-4 py-2 text-xs font-semibold text-accent-bright transition group-hover:bg-accent group-hover:text-on-accent">
              {isAr ? 'اطلب عن طريق الدعم' : 'Request via Support'}
            </span>
          </Link>
        )}
      </div>

      {filteredProducts.length === 0 && (
        <p className="mt-4 text-xs text-ink-muted">
          {isAr
            ? 'مفيش اشتراكات في القسم ده حالياً. تقدر تطلبه من الكارت اللي فوق.'
            : 'No subscriptions are currently published under this category yet. Use the card above to request one.'}
        </p>
      )}
    </section>
  );
}
