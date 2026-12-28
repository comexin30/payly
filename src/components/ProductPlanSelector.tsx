'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { CustomerAccountType, Product } from '@/lib/types';
import { formatEGP } from '@/lib/format';
import { useLocale } from '@/components/LocaleProvider';
import { translateAccountType, translateCategory } from '@/lib/i18n/messages';
import { localizeProduct, localizeVariant } from '@/lib/i18n/localize';

function splitItems(value: string) {
  return value.split(/\n|•|;/).map((item) => item.trim()).filter(Boolean);
}

export function ProductPlanSelector({ product, reviewAverage, reviewCount }: { product: Product; reviewAverage: number; reviewCount: number }) {
  const router = useRouter();
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const variants = useMemo(
    () => (product.variants ?? []).filter((variant) => variant.active).sort((a, b) => a.display_position - b.display_position || a.price_egp - b.price_egp),
    [product.variants]
  );
  const [selectedId, setSelectedId] = useState(variants[0]?.id ?? '');
  const selected = variants.find((variant) => variant.id === selectedId) ?? variants[0] ?? null;

  const fulfillmentType = product.account_fulfillment_type ?? 'both';
  const [accountType, setAccountType] = useState<CustomerAccountType | ''>(
    fulfillmentType === 'new_only' ? 'new' : fulfillmentType === 'existing_only' ? 'existing' : ''
  );
  const [accountError, setAccountError] = useState(false);

  const localizedProduct = localizeProduct(product, locale);
  const localizedSelected = selected ? localizeVariant(selected, product, locale) : null;

  const details = localizedSelected && selected ? {
    planName: localizedSelected.name,
    shortDescription: localizedSelected.short_description,
    description: localizedSelected.description,
    duration: localizedSelected.duration,
    price: Number(selected.price_egp),
    fulfillmentTime: localizedSelected.fulfillment_time,
    whatYouReceive: localizedSelected.what_you_receive,
    conditions: localizedSelected.conditions,
  } : {
    planName: localizedProduct.name,
    shortDescription: localizedProduct.short_description,
    description: localizedProduct.description,
    duration: localizedProduct.duration,
    price: Number(product.price_egp),
    fulfillmentTime: localizedProduct.fulfillment_time,
    whatYouReceive: localizedProduct.what_you_receive,
    conditions: localizedProduct.conditions,
  };

  const included = details.whatYouReceive
    ? splitItems(details.whatYouReceive)
    : [isAr ? 'تسليم تفاصيل طلبك بعد مراجعة التحويل يدوياً' : 'Order delivery after manual payment verification'];

  function handleContinueToCheckout() {
    if (!accountType) {
      setAccountError(true);
      document.getElementById('account-setup-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const params = new URLSearchParams();
    if (selected) params.set('variant', selected.id);
    params.set('accountType', accountType);
    router.push(`/checkout/${product.slug}?${params.toString()}`);
  }

  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="card animate-rise p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-[#F5F2EB]">
            {product.image_url ? (
              <Image src={product.image_url} alt={localizedProduct.name} fill sizes="96px" className="object-contain p-3" />
            ) : (
              <span className="flex h-full items-center justify-center font-display text-4xl font-semibold text-[#0B0C0E]">
                {localizedProduct.name.charAt(0)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-accent-pale px-2.5 py-1 text-xs font-semibold text-accent-ink">
                {translateCategory(product.category, locale)}
              </span>
              {reviewCount > 0 ? (
                <span className="text-xs text-ink-soft tabular">
                  <span className="text-gold">★</span> {reviewAverage.toFixed(1)} ({reviewCount}{' '}
                  {isAr ? (reviewCount === 1 ? 'تقييم' : 'تقييمات') : reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              ) : (
                <span className="text-xs text-ink-muted">
                  {isAr ? 'مفيش تقييمات لسه' : 'No reviews yet'}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-[2.25rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.75rem]">
              {localizedProduct.name}
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-6 text-ink-soft">{localizedProduct.short_description}</p>
          </div>
        </div>

        {variants.length > 0 && (
          <div className="mt-7 rounded-xl border border-line-strong bg-recessed/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">{isAr ? 'اختار الباقة أو العرض' : 'Select an option'}</h2>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {isAr ? 'السعر والتفاصيل بتتغير حسب الاختيار اللي بتحدده.' : 'Price and delivery details update for the chosen option.'}
                </p>
              </div>
              <span className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft tabular">
                {variants.length} {isAr ? (variants.length === 1 ? 'اختيار' : 'اختيارات') : variants.length === 1 ? 'option' : 'options'}
              </span>
            </div>
            <label className="sr-only" htmlFor="subscription-option">
              {isAr ? 'اختيار العرض' : 'Product option'}
            </label>
            <div className="relative mt-3">
              <select
                id="subscription-option"
                value={selected?.id ?? ''}
                onChange={(event) => setSelectedId(event.target.value)}
                className="input appearance-none pe-10 text-sm font-semibold text-ink tabular"
              >
                {variants.map((variant) => {
                  const lv = localizeVariant(variant, product, locale);
                  return (
                    <option key={variant.id} value={variant.id}>
                      {lv.name} — {formatEGP(variant.price_egp, locale)}
                    </option>
                  );
                })}
              </select>
              <svg viewBox="0 0 16 16" aria-hidden="true" className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        )}

        {/* Account setup selection */}
        <div
          id="account-setup-section"
          className={`mt-5 rounded-xl border p-4 sm:p-5 transition ${
            accountError ? 'border-danger/60 bg-danger-bg/60' : 'border-line-strong bg-recessed/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">{isAr ? 'تجهيز الحساب' : 'Account setup'}</h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                {fulfillmentType === 'both'
                  ? isAr
                    ? 'اختار تحب طلبك يوصلك إزاي.'
                    : 'Choose how you want this order delivered.'
                  : isAr
                  ? 'طريقة التسليم متحددة جاهزة للمنتج ده.'
                  : 'Delivery mode is pre-selected for this product.'}
              </p>
            </div>
            {fulfillmentType === 'both' && (
              <span className="text-[11px] font-medium text-accent">{isAr ? 'مطلوب' : 'Required'}</span>
            )}
          </div>

          {fulfillmentType === 'both' ? (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label={isAr ? 'تجهيز الحساب' : 'Account setup'}>
              {(
                [
                  {
                    value: 'new' as const,
                    label: isAr ? 'حساب جديد' : 'New account',
                    desc: isAr ? 'بنجهزلك حساب جديد جاهز للاستخدام.' : 'Ready-to-use subscription account delivered to you.',
                  },
                  {
                    value: 'existing' as const,
                    label: isAr ? 'تفعيل على حسابي الحالي' : 'Activate on my current account',
                    desc: isAr ? 'التفعيل بيتم مباشرة على حسابك الحالي.' : 'Applied directly to your own existing account.',
                  },
                ]
              ).map((option) => {
                const active = accountType === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                      active
                        ? 'border-accent bg-accent-pale text-accent-bright shadow-[0_0_0_1px_rgb(var(--accent)/0.3)]'
                        : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    <input
                      type="radio"
                      name="product-account-type"
                      value={option.value}
                      checked={active}
                      onChange={() => {
                        setAccountType(option.value);
                        setAccountError(false);
                      }}
                      className="mt-1 h-4 w-4 shrink-0 accent-accent"
                    />
                    <span>
                      <span className={`block text-sm font-semibold ${active ? 'text-accent-bright' : 'text-ink'}`}>
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-ink-soft">
                        {option.desc}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-accent/35 bg-accent-pale p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent">
                ✓
              </span>
              <div>
                <p className="text-sm font-semibold text-accent-bright">
                  {fulfillmentType === 'new_only'
                    ? isAr ? 'حساب جديد' : 'New account'
                    : isAr ? 'تفعيل على حسابي الحالي' : 'Activate on my current account'}
                </p>
                <p className="text-xs text-ink-soft">
                  {fulfillmentType === 'new_only'
                    ? isAr ? 'هيتسلملك كحساب اشتراك جديد جاهز.' : 'Delivered as a dedicated new subscription account.'
                    : isAr ? 'هيتفعل مباشرة على حسابك الحالي.' : 'Activated directly on your existing account.'}
                </p>
              </div>
            </div>
          )}

          {accountError && (
            <p role="alert" className="field-error-text mt-2.5">
              {isAr
                ? 'اختار "حساب جديد" أو "تفعيل على حسابي الحالي" الأول قبل ما تكمل.'
                : 'Please choose either New account or Activate on my current account before continuing.'}
            </p>
          )}
        </div>

        <div key={selected?.id ?? 'single'} className="animate-plan-change">
          {variants.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="rounded-md border border-accent/30 bg-accent-pale px-3 py-1.5 text-xs font-semibold text-accent-bright">{details.planName}</span>
              <span className="text-sm font-bold text-accent tabular">{formatEGP(details.price, locale)}</span>
              <span className="text-xs text-ink-soft">{details.duration}</span>
            </div>
          )}
          {details.shortDescription && variants.length > 0 && (
            <p className="mt-4 text-sm font-semibold leading-6 text-ink">{details.shortDescription}</p>
          )}
          {details.description && (
            <p className="mt-4 max-w-2xl whitespace-pre-line text-sm leading-7 text-ink-soft">{details.description}</p>
          )}

          <div className="mt-7 border-t border-line pt-6">
            <p className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
              {isAr ? 'اللي هتستلمه' : 'What you receive'}
            </p>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {included.map((item, index) => (
                <li key={`${item}-${index}`} className="flex gap-2.5 text-sm leading-6 text-ink-soft">
                  <svg viewBox="0 0 16 16" className="mt-1 h-4 w-4 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M3.2 8.4 6.4 11.6 12.8 4.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <dl className="mt-7 grid gap-3 border-t border-line pt-6 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">{isAr ? 'المدة' : 'Duration'}</dt>
              <dd className="mt-1 font-semibold text-ink">{details.duration}</dd>
            </div>
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">{isAr ? 'وقت التسليم' : 'Fulfillment'}</dt>
              <dd className="mt-1 font-semibold text-ink">{details.fulfillmentTime}</dd>
            </div>
            <div className="rounded-lg border border-line bg-recessed/50 p-3.5">
              <dt className="text-xs font-medium text-ink-muted">{isAr ? 'طريقة الدفع' : 'Payment'}</dt>
              <dd className="mt-1 font-semibold text-ink">{isAr ? 'InstaPay أو Telda (جنيه)' : 'InstaPay or Telda (EGP)'}</dd>
            </div>
          </dl>

          {details.conditions && (
            <div className="mt-6 rounded-xl border border-line bg-recessed/40 p-4">
              <p className="text-xs font-semibold text-ink">{isAr ? 'الشروط' : 'Conditions'}</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-ink-soft">{details.conditions}</p>
            </div>
          )}
        </div>
      </section>

      <aside className="vault-panel animate-rise-delay-1 h-fit overflow-hidden rounded-2xl text-ink lg:sticky lg:top-24">
        <div className="border-b border-line p-6">
          <p className="text-xs font-medium text-accent">{isAr ? 'ملخص الطلب' : 'Order summary'}</p>
          <p className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
            {details.planName}
          </p>
          <p className="mt-1 text-sm text-ink-soft">{details.duration}</p>
          <p className="mt-3 text-xs font-medium text-ink-soft">
            {isAr ? 'الحساب: ' : 'Account: '}
            <span className={accountType ? 'font-semibold text-ink' : 'text-ink-muted'}>
              {accountType ? translateAccountType(accountType, locale) : isAr ? 'اختار من فوق' : 'Select above'}
            </span>
          </p>
          <p className="mt-4 text-4xl font-bold tracking-tight text-accent-bright tabular">{formatEGP(details.price, locale)}</p>
        </div>
        <div className="p-6">
          <button type="button" onClick={handleContinueToCheckout} className="btn-primary w-full py-3">
            {isAr ? 'كمّل للدفع' : 'Continue to checkout'}
          </button>
          <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-xs text-ink-soft">
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>{isAr ? 'سعر الخيار النهائي بالجنيه المصري' : 'Exact selected-option price in EGP'}</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>{isAr ? 'مراجعة يدوية لتحويل InstaPay أو Telda' : 'Manual InstaPay or Telda verification'}</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-semibold text-accent" aria-hidden="true">✓</span>
              <span>{isAr ? 'تتبع مباشر للطلب ودعم متواصل' : 'Live order tracking and support'}</span>
            </li>
          </ul>
          <p className="mt-5 text-[11px] leading-4 text-ink-muted">
            {isAr
              ? 'Payly مش بيسحب من أي كارت تلقائي ومش بيحوّل الجنيه لأي عملة تانية.'
              : 'Payly does not automatically charge a card or convert EGP to another currency.'}
          </p>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-obsidian/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-ink-soft">{details.planName}</p>
            <p className="text-lg font-bold leading-tight text-ink tabular">{formatEGP(details.price, locale)}</p>
          </div>
          <button type="button" onClick={handleContinueToCheckout} className="btn-primary shrink-0 px-5 py-2.5 text-xs">
            {isAr ? 'كمّل' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
