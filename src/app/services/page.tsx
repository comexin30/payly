import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { CatalogFiltersShell } from '@/components/CatalogFiltersShell';
import { SortSelect } from '@/components/SortSelect';
import { getActiveProducts } from '@/lib/products';
import { isProductCategory, isProductSort, PRODUCT_CATEGORIES } from '@/lib/catalog';
import { getSiteUrl } from '@/lib/siteUrl';

export const metadata: Metadata = {
  title: 'Subscriptions',
  description: 'Browse app subscriptions priced in EGP and paid manually via InstaPay or Telda.',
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
  const raw = await searchParams;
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
    <div className="container-page py-6 sm:py-8">
      <section className="hero-shell animate-rise px-5 py-8 sm:px-8 sm:py-10">
        <div className="premium-grid absolute inset-0 opacity-70" />
        <div className="ambient-orb -right-20 top-4 h-64 w-64 bg-[#7c4dff]/10 blur-3xl" />
        <div className="ambient-orb bottom-[-120px] left-10 h-72 w-72 bg-[#53c9ff]/10 blur-3xl animation-delay-2" />
        <div className="relative grid gap-5 lg:grid-cols-[1.15fr_.85fr] lg:items-end">
          <div>
            <p className="section-kicker">Subscription catalog</p>
            <h1 className="page-title mt-2">Curated app subscriptions, presented in a cleaner premium flow.</h1>
            <p className="mt-4 max-w-2xl muted">Browse available apps, compare pricing in EGP, filter by category, and complete checkout later using your exact selected plan through InstaPay or Telda.</p>
          </div>
          <div className="premium-panel p-4 sm:p-5">
            <form action="/services" className="grid gap-3">
              {category && <input type="hidden" name="category" value={category} />}
              <label className="text-[11px] font-bold uppercase tracking-[0.18em] text-purple/70">Search the catalog</label>
              <div className="flex gap-2">
                <input name="q" defaultValue={q} placeholder="Search subscriptions…" className="input" aria-label="Search subscriptions" />
                <button className="btn-primary shrink-0 px-4">Search</button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <div className="mt-7 grid gap-6 lg:grid-cols-[265px_1fr]">
        <CatalogFiltersShell activeCount={activeFilterCount}>
          <div className="rounded-[24px] border border-purple/10 bg-[linear-gradient(135deg,rgba(240,236,255,.72),rgba(255,255,255,.92),rgba(237,248,255,.92))] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-purple/70">Categories</p>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
              <Link
                href={queryHref(current, { category: undefined })}
                className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition lg:w-full ${!category ? 'bg-white text-purple shadow-sm ring-1 ring-purple/10' : 'text-ink-soft hover:bg-white/70 hover:text-ink'}`}
              >
                <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />All subscriptions</span>
                <span className="text-[10px] opacity-65">{allActiveProducts.length}</span>
              </Link>
              {visibleCategories.map((cat) => (
                <Link
                  key={cat}
                  href={queryHref(current, { category: cat })}
                  className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition lg:w-full ${category === cat ? 'bg-white text-purple shadow-sm ring-1 ring-purple/10' : 'text-ink-soft hover:bg-white/70 hover:text-ink'}`}
                >
                  <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />{cat}</span>
                  <span className="text-[10px] opacity-65">{categoryCounts.get(cat) ?? 0}</span>
                </Link>
              ))}
            </div>
          </div>

          <form action="/services" className="mt-5 border-t border-line pt-4">
            {q && <input type="hidden" name="q" value={q} />}
            {category && <input type="hidden" name="category" value={category} />}
            {sort !== 'featured' && <input type="hidden" name="sort" value={sort} />}
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-ink-soft">Price (EGP)</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input name="min" type="number" min="0" defaultValue={min} placeholder="Min" className="input py-2.5 text-xs" />
              <input name="max" type="number" min="0" defaultValue={max} placeholder="Max" className="input py-2.5 text-xs" />
            </div>
            <button className="btn-secondary mt-3 w-full py-2.5 text-xs">Apply price</button>
          </form>

          {activeFilterCount > 0 && (
            <Link href={q ? `/services?q=${encodeURIComponent(q)}` : '/services'} className="mt-3 block text-center text-xs font-semibold text-purple hover:underline">
              Clear active filters
            </Link>
          )}
        </CatalogFiltersShell>

        <div className="min-w-0">
          <div className="premium-panel mb-4 p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-ink-soft">
                  {products.length} {products.length === 1 ? 'subscription' : 'subscriptions'}
                  {q ? <> matching <strong className="text-ink">“{q}”</strong></> : null}
                  {category ? <> in <strong className="text-ink">{category}</strong></> : null}
                </p>
              </div>
              <form action="/services" className="flex flex-wrap items-center gap-2">
                {q && <input type="hidden" name="q" value={q} />}
                {category && <input type="hidden" name="category" value={category} />}
                {min !== undefined && <input type="hidden" name="min" value={min} />}
                {max !== undefined && <input type="hidden" name="max" value={max} />}
                <label htmlFor="sort" className="text-xs text-ink-soft">Sort</label>
                <SortSelect defaultValue={sort} />
                <button className="btn-secondary py-2.5 text-xs sr-only sm:not-sr-only">Go</button>
              </form>
            </div>
          </div>

          {products.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="premium-panel p-8 text-center text-sm text-ink-soft">
              <p>No subscriptions match those filters.</p>
              <Link href="/services" className="mt-3 inline-block font-semibold text-purple hover:underline">Clear filters</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
