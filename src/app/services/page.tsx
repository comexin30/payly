import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { CatalogFiltersShell } from '@/components/CatalogFiltersShell';
import { SortSelect } from '@/components/SortSelect';
import { getActiveProducts } from '@/lib/products';
import { isProductCategory, isProductSort, PRODUCT_CATEGORIES } from '@/lib/catalog';
import { getSiteUrl } from '@/lib/siteUrl';
import { getServerLocale } from '@/lib/i18n/server';
import { translateCategory } from '@/lib/i18n/messages';

export const metadata: Metadata = {
  title: 'Store',
  description: 'Browse digital subscriptions, accounts, in-game top-ups, and gift cards priced in EGP via InstaPay or Telda.',
  alternates: { canonical: `${getSiteUrl()}/services` },
};

type SearchParams = {
  q?: string;
  category?: string;
  sort?: string;
  min?: string;
  max?: string;
};

function queryHref(current: SearchParams, patch: Partial<SearchParams>) {
  const params = new URLSearchParams();
  const next = { ...current, ...patch };
  for (const [key, value] of Object.entries(next)) {
    if (value && value !== 'featured') params.set(key, value);
  }
  const qs = params.toString();
  return `/services${qs ? `?${qs}` : ''}`;
}

export default async function ServicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [raw, locale] = await Promise.all([searchParams, getServerLocale()]);
  const isAr = locale === 'ar';
  const q = raw.q?.trim().slice(0, 100) ?? '';
  const category = isProductCategory(raw.category) ? raw.category : undefined;
  const sort = isProductSort(raw.sort) ? raw.sort : 'featured';
  const min = raw.min && Number.isFinite(Number(raw.min)) && Number(raw.min) >= 0 ? Number(raw.min) : undefined;
  const max = raw.max && Number.isFinite(Number(raw.max)) && Number(raw.max) >= 0 ? Number(raw.max) : undefined;

  const hasFilters = Boolean(q || category || min !== undefined || max !== undefined);
  const [products, allActiveProducts] = hasFilters
    ? await Promise.all([
        getActiveProducts({ q, category, sort, minPrice: min, maxPrice: max }),
        getActiveProducts(),
      ])
    : await getActiveProducts({ sort }).then((items) => [items, items] as const);

  const categoryCounts = new Map<string, number>();
  for (const item of allActiveProducts) {
    categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
  }
  const visibleCategories = PRODUCT_CATEGORIES.filter(
    (cat) => (categoryCounts.get(cat) ?? 0) > 0 || cat === category
  );
  const activeFilterCount = (category ? 1 : 0) + (min !== undefined || max !== undefined ? 1 : 0);

  const current: SearchParams = {
    ...(q ? { q } : {}),
    ...(category ? { category } : {}),
    ...(sort !== 'featured' ? { sort } : {}),
    ...(min !== undefined ? { min: String(min) } : {}),
    ...(max !== undefined ? { max: String(max) } : {}),
  };

  return (
    <div className="container-page py-8 sm:py-10">
      <section className="card animate-rise p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
          <div>
            <p className="section-kicker">{isAr ? 'المتجر الرقمي' : 'Digital marketplace'}</p>
            <h1 className="page-title mt-1.5">
              {isAr ? 'تصفح كل المنتجات المتاحة.' : 'Browse all digital products.'}
            </h1>
            <p className="mt-3 max-w-2xl muted">
              {isAr
                ? 'اشتراكات، حسابات رقمية، شحن ألعاب وبطاقات هدايا — قارن الأسعار بالجنيه وادفع يدوياً عبر InstaPay أو Telda.'
                : 'Subscriptions, accounts, in-game top-ups, and gift cards — compare EGP pricing and check out manually through InstaPay or Telda.'}
            </p>
          </div>
          <form action="/services" className="grid gap-2">
            {category && <input type="hidden" name="category" value={category} />}
            <label htmlFor="catalog-search" className="text-xs font-medium text-ink-soft">
              {isAr ? 'دوّر في المتجر' : 'Search the store'}
            </label>
            <div className="flex gap-2">
              <input
                id="catalog-search"
                name="q"
                defaultValue={q}
                placeholder={isAr ? 'ابحث عن منتج، تطبيق، أو شحن…' : 'Search products, apps, or top-ups…'}
                className="input"
                aria-label={isAr ? 'ابحث عن منتج' : 'Search products'}
              />
              <button className="btn-primary shrink-0 px-4">{isAr ? 'بحث' : 'Search'}</button>
            </div>
          </form>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        <CatalogFiltersShell activeCount={activeFilterCount}>
          <div>
            <p className="text-xs font-semibold text-ink">{isAr ? 'الأقسام' : 'Categories'}</p>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
              <Link
                href={queryHref(current, { category: undefined })}
                className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-start text-xs font-medium transition lg:w-full ${
                  !category ? 'bg-accent-pale font-semibold text-accent-ink' : 'text-ink-soft hover:bg-recessed/70 hover:text-ink'
                }`}
              >
                <span>{isAr ? 'كل المنتجات' : 'All products'}</span>
                <span className="text-[11px] tabular opacity-75">{allActiveProducts.length}</span>
              </Link>
              {visibleCategories.map((cat) => (
                <Link
                  key={cat}
                  href={queryHref(current, { category: cat })}
                  className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-start text-xs font-medium transition lg:w-full ${
                    category === cat ? 'bg-accent-pale font-semibold text-accent-ink' : 'text-ink-soft hover:bg-recessed/70 hover:text-ink'
                  }`}
                >
                  <span>{translateCategory(cat, locale)}</span>
                  <span className="text-[11px] tabular opacity-75">{categoryCounts.get(cat) ?? 0}</span>
                </Link>
              ))}
            </div>
          </div>

          <form action="/services" className="mt-5 border-t border-line pt-5">
            {q && <input type="hidden" name="q" value={q} />}
            {category && <input type="hidden" name="category" value={category} />}
            {sort !== 'featured' && <input type="hidden" name="sort" value={sort} />}
            <p className="text-xs font-semibold text-ink">{isAr ? 'السعر (جنيه)' : 'Price range (EGP)'}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <input name="min" type="number" min="0" defaultValue={min} placeholder={isAr ? 'من' : 'Min'} className="input py-2 text-xs tabular" />
              <input name="max" type="number" min="0" defaultValue={max} placeholder={isAr ? 'لحد' : 'Max'} className="input py-2 text-xs tabular" />
            </div>
            <button className="btn-secondary mt-3 w-full py-2 text-xs">{isAr ? 'تطبيق السعر' : 'Apply price'}</button>
          </form>

          {activeFilterCount > 0 && (
            <Link href={q ? `/services?q=${encodeURIComponent(q)}` : '/services'} className="mt-3 block text-center text-xs font-semibold text-accent hover:underline">
              {isAr ? 'مسح الفلاتر' : 'Clear active filters'}
            </Link>
          )}
        </CatalogFiltersShell>

        <div className="min-w-0">
          <div className="card mb-4 px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-soft">
                <strong className="font-semibold text-ink tabular">{products.length}</strong>{' '}
                {isAr
                  ? products.length === 1 ? 'منتج' : 'منتجات'
                  : products.length === 1 ? 'product' : 'products'}
                {q ? (
                  <> {isAr ? 'مطابق لـ' : 'matching'} <strong className="text-ink">&ldquo;{q}&rdquo;</strong></>
                ) : null}
                {category ? (
                  <> {isAr ? 'في' : 'in'} <strong className="text-ink">{translateCategory(category, locale)}</strong></>
                ) : null}
              </p>
              <form action="/services" className="flex flex-wrap items-center gap-2">
                {q && <input type="hidden" name="q" value={q} />}
                {category && <input type="hidden" name="category" value={category} />}
                {min !== undefined && <input type="hidden" name="min" value={min} />}
                {max !== undefined && <input type="hidden" name="max" value={max} />}
                <label htmlFor="sort" className="text-xs text-ink-soft">{isAr ? 'ترتيب' : 'Sort'}</label>
                <SortSelect defaultValue={sort} />
                <button className="btn-secondary sr-only py-2 text-xs sm:not-sr-only">{isAr ? 'تطبيق' : 'Apply'}</button>
              </form>
            </div>
          </div>

          {products.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => <ProductCard key={product.id} product={product} locale={locale} />)}
            </div>
          ) : (
            <div className="card p-8 text-center text-sm text-ink-soft">
              <p>{isAr ? 'مفيش منتجات مطابقة للفلاتر دي.' : 'No products match those filters.'}</p>
              <Link href="/services" className="mt-3 inline-block font-semibold text-accent hover:underline">
                {isAr ? 'مسح الفلاتر' : 'Clear filters'}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
