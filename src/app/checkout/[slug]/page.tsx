import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getProductBySlug } from '@/lib/products';
import { getSettings } from '@/lib/settings';
import { formatEGP } from '@/lib/format';
import { CheckoutForm } from '@/components/CheckoutForm';
import { CustomerAccountType } from '@/lib/types';
import { getServerLocale } from '@/lib/i18n/server';
import { translateAccountType } from '@/lib/i18n/messages';
import { localizeProduct, localizeVariant } from '@/lib/i18n/localize';

export const metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variant?: string; coupon?: string; accountType?: string }>;
}) {
  const [{ slug }, query, locale] = await Promise.all([params, searchParams, getServerLocale()]);
  const isAr = locale === 'ar';
  const [product, settings] = await Promise.all([getProductBySlug(slug), getSettings()]);
  if (!product) notFound();

  const variants = (product.variants ?? []).filter((variant) => variant.active);
  const selectedVariant = variants.find((variant) => variant.id === query.variant) ?? variants[0] ?? null;
  const localizedProduct = localizeProduct(product, locale);
  const localizedVariant = selectedVariant ? localizeVariant(selectedVariant, product, locale) : null;
  const price = selectedVariant?.price_egp ?? product.price_egp;
  const duration = localizedVariant?.duration ?? localizedProduct.duration;
  const fulfillmentTime = localizedVariant?.fulfillment_time ?? localizedProduct.fulfillment_time;

  const fulfillmentType = product.account_fulfillment_type ?? 'both';
  const initialAccountType: CustomerAccountType | null =
    fulfillmentType === 'new_only'
      ? 'new'
      : fulfillmentType === 'existing_only'
      ? 'existing'
      : query.accountType === 'new' || query.accountType === 'existing'
      ? query.accountType
      : null;

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mb-6 flex items-center gap-2.5 text-xs font-medium text-ink-soft animate-rise">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-on-accent tabular">1</span>
        <span className="hidden font-semibold text-ink sm:inline">{isAr ? 'البيانات' : 'Details'}</span>
        <span className="h-px w-8 bg-line-strong" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line-strong bg-recessed text-[11px] font-semibold text-ink-soft tabular">2</span>
        <span className="hidden sm:inline">{isAr ? 'التحويل' : 'Payment'}</span>
        <span className="h-px w-8 bg-line" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-recessed text-[11px] font-semibold text-ink-muted tabular">3</span>
        <span className="hidden sm:inline">{isAr ? 'المراجعة' : 'Verification'}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
        <aside className="animate-rise-delay-1 lg:sticky lg:top-24">
          <div className="card overflow-hidden p-0">
            <div className="border-b border-accent/20 bg-obsidian p-6 text-ink">
              <p className="text-xs font-medium text-accent">{isAr ? 'دفع يدوي بالجنيه' : 'Manual EGP checkout'}</p>
              <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink">
                {isAr ? 'كمّل طلبك' : 'Complete your order'}
              </h1>
              <p className="mt-2.5 max-w-md text-sm leading-6 text-ink-soft">
                {isAr
                  ? 'حوّل محلياً عبر InstaPay أو Telda. فريقنا بيراجع كل تحويل يدوياً قبل تسليم طلبك.'
                  : 'Transfer locally via InstaPay or Telda. A person reviews every payment before your order is delivered.'}
              </p>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-4">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-[#F5F2EB]">
                  {product.image_url ? (
                    <Image src={product.image_url} alt={localizedProduct.name} fill sizes="56px" className="object-contain p-2" />
                  ) : (
                    <span className="font-display text-2xl font-semibold text-[#0B0C0E]">{localizedProduct.name.charAt(0)}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-ink">{localizedProduct.name}</p>
                  {localizedVariant && <p className="mt-0.5 text-xs font-semibold text-accent">{localizedVariant.name}</p>}
                  <p className="mt-0.5 text-xs text-ink-soft">{duration} — {fulfillmentTime}</p>
                  <p className="mt-1 text-lg font-bold text-ink tabular">{formatEGP(price, locale)}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-line bg-recessed/55 px-3.5 py-2.5 text-xs">
                <span className="text-ink-muted">{isAr ? 'تجهيز الحساب' : 'Account setup'}</span>
                <span className="font-semibold text-ink">
                  {initialAccountType
                    ? translateAccountType(initialAccountType, locale)
                    : isAr ? 'اختار في النموذج' : 'Choose in form'}
                </span>
              </div>

              {variants.length > 1 && (
                <p className="mt-3 rounded-lg border border-line bg-recessed/50 px-3.5 py-2.5 text-xs leading-5 text-ink-soft">
                  {isAr ? (
                    <>الاختيار المحدد: <strong className="font-semibold text-ink">{localizedVariant?.name}</strong>. ارجع لصفحة المنتج لو حابب تغيّره.</>
                  ) : (
                    <>Selected option: <strong className="font-semibold text-ink">{localizedVariant?.name}</strong>. Return to the product page to switch options.</>
                  )}
                </p>
              )}

              <div className="mt-6 grid divide-y divide-line border-t border-line pt-4 text-xs sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-1 lg:divide-y xl:grid-cols-3 xl:divide-y-0">
                {(isAr
                  ? [
                      ['بالجنيه بس', 'مفيش تحويل عملة'],
                      ['مراجعة يدوية', 'شخص بيراجع التحويل'],
                      ['متابعة لحظية', 'تحديثات حالة الطلب'],
                    ]
                  : [
                      ['EGP only', 'No currency conversion'],
                      ['Manual check', 'Human payment review'],
                      ['Trackable', 'Live order updates'],
                    ]
                ).map(([title, detail], index) => (
                  <div
                    key={title}
                    className={
                      index === 0
                        ? 'py-2.5 sm:pe-3 lg:px-0 lg:py-2.5 xl:pe-3'
                        : index === 1
                        ? 'py-2.5 sm:border-s sm:border-line sm:px-3 lg:border-s-0 lg:px-0 lg:py-2.5 xl:border-s xl:px-3'
                        : 'py-2.5 sm:border-s sm:border-line sm:ps-3 lg:border-s-0 lg:px-0 lg:py-2.5 xl:border-s xl:ps-3'
                    }
                  >
                    <p className="font-semibold text-ink">{title}</p>
                    <p className="mt-0.5 leading-4 text-ink-soft">{detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <CheckoutForm
          product={product}
          selectedVariant={selectedVariant}
          settings={settings}
          initialCoupon={query.coupon}
          initialAccountType={initialAccountType}
        />
      </div>
    </div>
  );
}
