'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { CustomerAccountType, Product, ProductVariant, PaymentMethod, SiteSettings } from '@/lib/types';
import { formatEGP } from '@/lib/format';
import { trackEvent } from '@/lib/analyticsClient';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/LocaleProvider';
import { translateAccountType } from '@/lib/i18n/messages';

type CheckoutField =
  | 'customer_name'
  | 'customer_email'
  | 'customer_whatsapp'
  | 'quantity'
  | 'account_type'
  | 'payment_method'
  | 'coupon_code'
  | 'referral_code'
  | 'terms_accepted';

type FieldErrors = Partial<Record<CheckoutField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_PATTERN = /^\d{6,15}$/;
const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  instapay: 'InstaPay',
  telda: 'Telda',
};

export function CheckoutForm({
  product,
  selectedVariant,
  settings,
  initialCoupon,
  initialAccountType,
}: {
  product: Product;
  selectedVariant?: ProductVariant | null;
  settings: SiteSettings;
  initialCoupon?: string;
  initialAccountType?: CustomerAccountType | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const startedRef = useRef(false);
  const [step, setStep] = useState<'details' | 'pay'>('details');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [orderTotal, setOrderTotal] = useState<number | null>(null);
  const [orderToken, setOrderToken] = useState<string | null>(null);
  const [orderPaymentRecipient, setOrderPaymentRecipient] = useState<string | null>(null);
  const [orderPaymentLink, setOrderPaymentLink] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'amount' | 'recipient' | null>(null);
  const [couponCode, setCouponCode] = useState(() => (initialCoupon ?? '').trim().toUpperCase().slice(0, 60));
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountType?: 'percent' | 'fixed';
    discountValue?: number;
    subtotal: number;
    discount: number;
    total: number;
  } | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const enabledMethods = (['instapay', 'telda'] as const).filter((m) =>
    m === 'instapay'
      ? settings.instapay_enabled && Boolean(settings.instapay_username.trim())
      : settings.telda_enabled && Boolean(settings.telda_username.trim())
  );

  const fulfillmentType = product.account_fulfillment_type ?? 'both';
  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    customer_whatsapp: '',
    quantity: 1,
    account_type: (
      fulfillmentType === 'new_only'
        ? 'new'
        : fulfillmentType === 'existing_only'
        ? 'existing'
        : initialAccountType ?? ''
    ) as CustomerAccountType | '',
    payment_method: (enabledMethods[0] ?? 'instapay') as PaymentMethod,
  });

  const unitPrice = selectedVariant?.price_egp ?? product.price_egp;
  const subtotal = unitPrice * form.quantity;
  const total = appliedCoupon?.total ?? subtotal;

  async function copyValue(key: 'amount' | 'recipient', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1800);
    } catch {
      // Clipboard unavailable — values remain selectable text.
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    trackEvent('checkout_started', { product_id: product.id, path: `/checkout/${product.slug}`, metadata: { product_variant_id: selectedVariant?.id ?? null } });
  }, [product.id, product.slug, selectedVariant?.id]);

  // Pre-fill signed-in user details so personal coupons match visibly in the form.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (cancelled || !user) return;
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
        const metaName = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
        const metaWhatsapp = typeof meta.whatsapp === 'string' ? meta.whatsapp.replace(/\D/g, '').slice(0, 15) : '';
        setForm((prev) => ({
          ...prev,
          customer_email: prev.customer_email || user.email || '',
          customer_name: prev.customer_name || metaName,
          customer_whatsapp: prev.customer_whatsapp || metaWhatsapp,
        }));
      } catch {
        // Guest checkout proceeds normally.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  function clearFieldError(field: CheckoutField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function focusFirstError(errors: FieldErrors) {
    const firstField = Object.keys(errors)[0] as CheckoutField | undefined;
    if (!firstField) return;
    requestAnimationFrame(() => {
      const wrapper = document.querySelector<HTMLElement>(`[data-checkout-field="${firstField}"]`);
      wrapper?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = wrapper?.querySelector<HTMLElement>('input, select, button, [tabindex]:not([tabindex="-1"])');
      window.setTimeout(() => focusable?.focus({ preventScroll: true }), 220);
    });
  }

  function validateDetails(): FieldErrors {
    const errors: FieldErrors = {};
    const name = form.customer_name.trim();
    const email = form.customer_email.trim();
    const whatsapp = form.customer_whatsapp.trim();

    if (!name) errors.customer_name = isAr ? 'اكتب اسمك الكامل.' : 'Enter your full name.';
    else if (name.length < 2) errors.customer_name = isAr ? 'الاسم لازم يكون حرفين على الأقل.' : 'Your name must contain at least 2 characters.';

    if (!email) errors.customer_email = isAr ? 'اكتب إيميلك.' : 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(email)) errors.customer_email = isAr ? 'اكتب إيميل صحيح، مثلاً name@example.com.' : 'Enter a valid email address, for example name@example.com.';

    if (whatsapp && !WHATSAPP_PATTERN.test(whatsapp)) {
      errors.customer_whatsapp = isAr ? 'رقم الواتساب لازم يكون 6 إلى 15 رقم بس من غير مسافات أو +.' : 'WhatsApp must contain 6–15 digits only, with no spaces, letters, + sign, or decimals.';
    }

    if (!Number.isInteger(form.quantity) || form.quantity < 1) errors.quantity = isAr ? 'الكمية لازم تكون رقم صحيح 1 أو أكتر.' : 'Quantity must be a whole number of at least 1.';
    else if (form.quantity > product.max_quantity) errors.quantity = isAr ? `أقصى كمية متاحة هي ${product.max_quantity}.` : `You can order at most ${product.max_quantity}.`;

    if (!form.account_type) {
      errors.account_type = isAr ? 'اختار حساب جديد أو تفعيل على حسابي الحالي.' : 'Choose New account or Activate on my current account.';
    }

    if (!enabledMethods.includes(form.payment_method as 'instapay' | 'telda')) {
      errors.payment_method = isAr ? 'اختار طريقة دفع متاحة.' : 'Choose an available payment method.';
    }

    if (!termsAccepted) errors.terms_accepted = isAr ? 'لازم توافق على الشروط وسياسة الاسترجاع والخصوصية عشان تكمل الطلب.' : 'Please accept the Terms, Refund Policy, and Privacy Policy to place the order.';

    return errors;
  }

  function mapServerErrors(data: { issues?: { fieldErrors?: Record<string, string[]> }; error?: string }): FieldErrors {
    const fields = data.issues?.fieldErrors;
    if (!fields) return {};
    const allowed = new Set<CheckoutField>([
      'customer_name', 'customer_email', 'customer_whatsapp', 'quantity', 'account_type', 'payment_method', 'coupon_code', 'referral_code', 'terms_accepted',
    ]);
    const next: FieldErrors = {};
    Object.entries(fields).forEach(([key, messages]) => {
      if (allowed.has(key as CheckoutField) && messages?.[0]) next[key as CheckoutField] = messages[0];
    });
    return next;
  }

  async function validateCouponFor(codeToCheck: string, qty: number, emailToUse?: string) {
    const cleanCode = codeToCheck.trim();
    if (!cleanCode) {
      setAppliedCoupon(null);
      setCouponMessage(null);
      clearFieldError('coupon_code');
      return;
    }
    setCheckingCoupon(true);
    setCouponMessage(null);
    clearFieldError('coupon_code');
    try {
      const candidateEmail = (emailToUse ?? form.customer_email).trim();
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_slug: product.slug,
          product_variant_id: selectedVariant?.id,
          quantity: qty,
          code: cleanCode,
          email: EMAIL_PATTERN.test(candidateEmail) ? candidateEmail : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponMessage(data.error ?? (isAr ? 'الكوبون مش شغال.' : 'Coupon could not be applied.'));
        return;
      }
      const nextSubtotal = Number(data.subtotal_egp ?? computeSubtotal(qty));
      const nextDiscount = Number(data.discount_egp);
      const nextTotal = Number(data.total_egp);
      setAppliedCoupon({
        code: String(data.code),
        discountType: data.discount_type === 'fixed' ? 'fixed' : 'percent',
        discountValue: Number(data.discount_value ?? 0),
        subtotal: nextSubtotal,
        discount: nextDiscount,
        total: nextTotal,
      });
      setCouponCode(String(data.code));
      const pctLabel =
        data.discount_type === 'percent' && Number(data.discount_value) > 0
          ? ` (-${Number(data.discount_value)}%)`
          : '';
      setCouponMessage(
        isAr
          ? `تم تطبيق الكوبون ${data.code}${pctLabel} — خصم ${formatEGP(nextDiscount, 'ar')}.`
          : `Coupon ${data.code}${pctLabel} applied — you save ${formatEGP(nextDiscount)}.`
      );
    } catch {
      setCouponMessage(isAr ? 'مقدرناش نتحقق من الكوبون دلوقتي، جرب تاني.' : 'Could not check this coupon right now. Please try again.');
    } finally {
      setCheckingCoupon(false);
    }
  }

  function computeSubtotal(qty: number) {
    return unitPrice * qty;
  }

  async function applyCoupon() {
    await validateCouponFor(couponCode, form.quantity);
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationErrors = validateDetails();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstError(validationErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          customer_name: form.customer_name.trim(),
          customer_email: form.customer_email.trim(),
          customer_whatsapp: form.customer_whatsapp.trim(),
          product_slug: product.slug,
          product_variant_id: selectedVariant?.id,
          account_type: form.account_type || undefined,
          coupon_code: appliedCoupon?.code || couponCode.trim() || undefined,
          referral_code: referralCode.trim() || undefined,
          terms_accepted: termsAccepted,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const serverFields = mapServerErrors(data);
        const message = String(data.error ?? 'Something went wrong.');

        if (/referral/i.test(message)) serverFields.referral_code = message;
        else if (/coupon/i.test(message)) serverFields.coupon_code = message;
        else if (/quantity|at most/i.test(message)) serverFields.quantity = message;
        else if (/payment method/i.test(message)) serverFields.payment_method = message;

        if (Object.keys(serverFields).length > 0) {
          setFieldErrors(serverFields);
          focusFirstError(serverFields);
        } else {
          setError(message);
        }
        return;
      }

      setOrderNumber(data.order_number);
      setOrderTotal(Number(data.total_egp));
      if (data.coupon_code && Number(data.discount_egp) > 0) {
        setAppliedCoupon((prev) => ({
          code: String(data.coupon_code),
          discountType: prev?.code === String(data.coupon_code) ? prev.discountType : undefined,
          discountValue: prev?.code === String(data.coupon_code) ? prev.discountValue : undefined,
          subtotal: Number(data.subtotal_egp ?? subtotal),
          discount: Number(data.discount_egp),
          total: Number(data.total_egp),
        }));
      }
      setOrderToken(String(data.guest_token || '').trim());
      setOrderPaymentRecipient(String(data.payment_recipient || '').trim());
      window.dispatchEvent(new Event('payly:promo-updated'));
      setOrderPaymentLink(data.payment_link ? String(data.payment_link).trim() : null);
      setStep('pay');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  const payableTotal = orderTotal ?? total;

  if (step === 'pay' && orderNumber) {
    return (
      <div className="card animate-rise overflow-hidden p-0">
        <div className="border-b border-line bg-recessed/50 px-6 py-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-accent">{isAr ? 'الطلب جاهز للتحويل' : 'Order ready for payment'}</p>
              <p className="mt-1 font-semibold text-ink tabular">{orderNumber}</p>
              {selectedVariant && <p className="mt-0.5 text-xs font-medium text-ink-soft">{product.name} · {selectedVariant.name}</p>}
              {form.account_type && (
                <p className="mt-0.5 text-xs text-accent">
                  {isAr ? 'الحساب: ' : 'Account: '}{translateAccountType(form.account_type, locale)}
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-md border border-accent/25 bg-accent-pale px-2.5 py-1 text-[11px] font-semibold text-accent-ink">
              {isAr ? 'مراجعة يدوية' : 'Manual verification'}
            </span>
          </div>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-ink-muted">{isAr ? 'المبلغ المطلوب تحويله' : 'Amount to send'}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              {appliedCoupon && (
                <span className="text-base font-medium text-ink-muted line-through tabular">
                  {formatEGP(appliedCoupon.subtotal, locale)}
                </span>
              )}
              <p className="text-3xl font-bold tracking-tight text-ink tabular">{formatEGP(payableTotal, locale)}</p>
            </div>
            <button
              type="button"
              onClick={() => copyValue('amount', String(payableTotal))}
              className="btn-secondary shrink-0 px-3.5 py-2 text-xs"
            >
              {copiedKey === 'amount' ? (isAr ? 'اتنسخ' : 'Copied') : (isAr ? 'نسخ المبلغ' : 'Copy amount')}
            </button>
          </div>
          {appliedCoupon && (
            <p className="mt-1 text-xs font-semibold text-accent tabular">
              {appliedCoupon.discountType === 'percent' && appliedCoupon.discountValue
                ? isAr
                  ? `وفّرت ${formatEGP(appliedCoupon.discount, 'ar')} (-${appliedCoupon.discountValue}%) بكود ${appliedCoupon.code}.`
                  : `You saved ${formatEGP(appliedCoupon.discount)} (-${appliedCoupon.discountValue}%) with ${appliedCoupon.code}.`
                : isAr
                ? `وفّرت ${formatEGP(appliedCoupon.discount, 'ar')} بكود ${appliedCoupon.code}.`
                : `You saved ${formatEGP(appliedCoupon.discount)} with ${appliedCoupon.code}.`}
            </p>
          )}

          {form.payment_method === 'instapay' ? (
            <div className="mt-6 space-y-4">
              <p className="text-sm text-ink-soft">
                {isAr ? (
                  <>حوّل <strong className="text-ink tabular">{formatEGP(payableTotal, 'ar')}</strong> بالظبط عبر InstaPay إلى:</>
                ) : (
                  <>Send exactly <strong className="text-ink tabular">{formatEGP(payableTotal)}</strong> via InstaPay to:</>
                )}
              </p>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/25 bg-accent-pale/55 px-4 py-3 font-semibold text-accent-ink">
                <span className="min-w-0 break-all" dir="ltr">{orderPaymentRecipient || (isAr ? 'غير متوفر حالياً — كلم الدعم' : 'Recipient unavailable — contact support')}</span>
                {orderPaymentRecipient && (
                  <button
                    type="button"
                    onClick={() => copyValue('recipient', orderPaymentRecipient)}
                    className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                  >
                    {copiedKey === 'recipient' ? (isAr ? 'اتنسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                  </button>
                )}
              </div>
              {orderPaymentLink && (
                <a href={orderPaymentLink} target="_blank" rel="noopener noreferrer" className="btn-dark w-full">
                  {isAr ? 'افتح InstaPay' : 'Open InstaPay'}
                </a>
              )}
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <p className="text-sm text-ink-soft">
                {isAr ? (
                  <>حوّل <strong className="text-ink tabular">{formatEGP(payableTotal, 'ar')}</strong> بالظبط عبر Telda إلى:</>
                ) : (
                  <>Send exactly <strong className="text-ink tabular">{formatEGP(payableTotal)}</strong> via Telda to:</>
                )}
              </p>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/25 bg-accent-pale/55 px-4 py-3 font-semibold text-accent-ink">
                <span className="min-w-0 break-all" dir="ltr">{orderPaymentRecipient || (isAr ? 'غير متوفر حالياً — كلم الدعم' : 'Recipient unavailable — contact support')}</span>
                {orderPaymentRecipient && (
                  <button
                    type="button"
                    onClick={() => copyValue('recipient', orderPaymentRecipient)}
                    className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                  >
                    {copiedKey === 'recipient' ? (isAr ? 'اتنسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="mt-5 rounded-lg border border-gold/25 bg-gold-light p-4 text-xs leading-5 text-gold">
            <p>
              {isAr
                ? 'اتأكد من بيانات المستلم قبل ما تحوّل. Payly مش بيسحب من كارت ومش بيأكد التحويل أوتوماتيك؛ كل تحويل بيتراجع يدوياً.'
                : 'Double-check the recipient before sending. Payly never charges your card and never confirms payments automatically; every InstaPay or Telda transfer is checked manually.'}
            </p>
          </div>

          <p className="mt-3 text-xs leading-5 text-ink-soft">
            {isAr
              ? 'بعتنالك كمان تأكيد الطلب على إيميلك — لو مش لاقيه في صندوق الوارد، راجع مجلد الـ Spam.'
              : "We also emailed your order confirmation — if you can't find it in your inbox, please check your spam/junk folder."}
          </p>

          <button
            onClick={() => orderToken && router.push(`/checkout/confirm/${orderNumber}?token=${encodeURIComponent(orderToken)}`)}
            disabled={!orderToken}
            className="btn-primary mt-6 w-full py-3 disabled:opacity-60"
          >
            {isAr ? 'خلصت التحويل، هبعت المرجع' : "I've completed the payment"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleCreateOrder} noValidate className="card animate-rise overflow-hidden p-0">
      <div className="border-b border-line bg-recessed/50 px-6 py-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-accent">{isAr ? 'بياناتك' : 'Your details'}</p>
            <p className="mt-1 text-lg font-semibold text-ink">{product.name}</p>
            {selectedVariant && <p className="mt-0.5 text-xs font-medium text-ink-soft">{selectedVariant.name}</p>}
            {form.account_type && (
              <p className="mt-0.5 text-xs font-medium text-accent">
                {translateAccountType(form.account_type, locale)}
              </p>
            )}
          </div>
          <div className="text-end">
            {appliedCoupon && (
              <p className="text-xs font-medium text-ink-muted line-through tabular">
                {formatEGP(appliedCoupon.subtotal, locale)}
              </p>
            )}
            <p className={`text-2xl font-bold tracking-tight tabular ${appliedCoupon ? 'text-accent-bright' : 'text-ink'}`}>
              {formatEGP(total, locale)}
            </p>
            {appliedCoupon && (
              <p className="text-[11px] font-semibold text-accent tabular">
                {appliedCoupon.discountType === 'percent' && appliedCoupon.discountValue
                  ? `−${appliedCoupon.discountValue}% (−${formatEGP(appliedCoupon.discount, locale)})`
                  : `−${formatEGP(appliedCoupon.discount, locale)}`}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="space-y-5">
          <Field id="customer_name" label={isAr ? 'الاسم الكامل' : 'Full name'} error={fieldErrors.customer_name} required optionalLabel={isAr ? 'اختياري' : 'Optional'}>
            <input
              id="customer_name"
              name="customer_name"
              autoComplete="name"
              value={form.customer_name}
              onChange={(e) => { setForm({ ...form, customer_name: e.target.value }); clearFieldError('customer_name'); }}
              aria-invalid={Boolean(fieldErrors.customer_name)}
              aria-describedby={fieldErrors.customer_name ? 'customer_name-error' : undefined}
              className={`input ${fieldErrors.customer_name ? 'input-error' : ''}`}
              placeholder={isAr ? 'اسمك بالكامل' : 'Your full name'}
            />
          </Field>

          <Field id="customer_email" label={isAr ? 'الإيميل' : 'Email'} error={fieldErrors.customer_email} required optionalLabel={isAr ? 'اختياري' : 'Optional'}>
            <input
              id="customer_email"
              name="customer_email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={form.customer_email}
              onChange={(e) => { setForm({ ...form, customer_email: e.target.value }); clearFieldError('customer_email'); }}
              aria-invalid={Boolean(fieldErrors.customer_email)}
              aria-describedby={fieldErrors.customer_email ? 'customer_email-error' : undefined}
              className={`input ${fieldErrors.customer_email ? 'input-error' : ''}`}
              placeholder="name@example.com"
            />
          </Field>

          <Field
            id="customer_whatsapp"
            label={isAr ? 'رقم الواتساب' : 'WhatsApp number'}
            error={fieldErrors.customer_whatsapp}
            optional
            optionalLabel={isAr ? 'اختياري' : 'Optional'}
            hint={isAr ? 'أرقام بس. بنستخدمه بس لو احتجنا نكلمك بخصوص الطلب.' : 'Digits only. We only use it if we need to contact you about this order.'}
          >
            <input
              id="customer_whatsapp"
              name="customer_whatsapp"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              pattern="[0-9]*"
              maxLength={15}
              value={form.customer_whatsapp}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 15);
                setForm({ ...form, customer_whatsapp: digitsOnly });
                clearFieldError('customer_whatsapp');
              }}
              aria-invalid={Boolean(fieldErrors.customer_whatsapp)}
              aria-describedby={fieldErrors.customer_whatsapp ? 'customer_whatsapp-error' : 'customer_whatsapp-hint'}
              className={`input ${fieldErrors.customer_whatsapp ? 'input-error' : ''}`}
              placeholder="01012345678"
            />
          </Field>

          <Field
            id="quantity"
            label={isAr ? 'الكمية' : 'Quantity'}
            error={fieldErrors.quantity}
            required
            optionalLabel={isAr ? 'اختياري' : 'Optional'}
            hint={isAr ? `الحد الأقصى ${product.max_quantity} في الطلب الواحد.` : `Maximum ${product.max_quantity} per order.`}
          >
            <input
              id="quantity"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={product.max_quantity}
              step={1}
              value={form.quantity}
              onChange={(e) => {
                const raw = Number(e.target.value);
                const next = Number.isFinite(raw) ? Math.max(1, Math.min(Math.trunc(raw), product.max_quantity)) : 1;
                setForm({ ...form, quantity: next });
                clearFieldError('quantity');
                if (appliedCoupon?.code) {
                  void validateCouponFor(appliedCoupon.code, next);
                }
              }}
              aria-invalid={Boolean(fieldErrors.quantity)}
              aria-describedby={fieldErrors.quantity ? 'quantity-error' : 'quantity-hint'}
              className={`input ${fieldErrors.quantity ? 'input-error' : ''}`}
            />
          </Field>

          <div data-checkout-field="coupon_code">
            <label htmlFor="coupon" className="flex items-center gap-2 text-sm font-medium text-ink">
              {isAr ? 'كود الخصم' : 'Coupon code'}{' '}
              <span className="rounded-full bg-paper-dim px-2 py-0.5 text-[10px] font-semibold text-ink-soft">
                {isAr ? 'اختياري' : 'Optional'}
              </span>
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="coupon"
                value={couponCode}
                onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setAppliedCoupon(null); setCouponMessage(null); clearFieldError('coupon_code'); }}
                className={`input ${fieldErrors.coupon_code || (couponMessage && !appliedCoupon) ? 'input-error' : ''}`}
                placeholder={isAr ? 'اكتب كود الخصم' : 'Enter coupon code'}
                aria-invalid={Boolean(fieldErrors.coupon_code || (couponMessage && !appliedCoupon))}
                aria-describedby={fieldErrors.coupon_code ? 'coupon_code-error' : undefined}
              />
              <button type="button" onClick={applyCoupon} disabled={checkingCoupon || !couponCode.trim()} className="btn-secondary shrink-0 px-4">
                {checkingCoupon ? (isAr ? 'جاري التحقق…' : 'Checking…') : (isAr ? 'تطبيق' : 'Apply')}
              </button>
            </div>
            {(fieldErrors.coupon_code || couponMessage) && (
              <p id="coupon_code-error" role={fieldErrors.coupon_code ? 'alert' : undefined} className={`mt-2 text-xs font-medium ${fieldErrors.coupon_code || !appliedCoupon ? 'text-danger' : 'text-emerald-dark'}`}>
                {fieldErrors.coupon_code || couponMessage}
              </p>
            )}
          </div>

          <Field id="referral_code" label={isAr ? 'كود الإحالة' : 'Referral code'} error={fieldErrors.referral_code} optional optionalLabel={isAr ? 'اختياري' : 'Optional'}>
            <input
              id="referral_code"
              value={referralCode}
              onChange={(e) => { setReferralCode(e.target.value.toUpperCase()); clearFieldError('referral_code'); }}
              className={`input ${fieldErrors.referral_code ? 'input-error' : ''}`}
              placeholder={isAr ? 'كود صديقك' : "Friend's referral code"}
              aria-invalid={Boolean(fieldErrors.referral_code)}
              aria-describedby={fieldErrors.referral_code ? 'referral_code-error' : undefined}
            />
          </Field>

          <fieldset data-checkout-field="account_type" aria-describedby={fieldErrors.account_type ? 'account_type-error' : undefined}>
            <legend className="text-sm font-medium text-ink">
              {isAr ? 'تجهيز الحساب' : 'Account setup'} {fulfillmentType === 'both' && <span className="text-danger" aria-hidden="true">*</span>}
            </legend>
            {fulfillmentType === 'both' ? (
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                {([
                  { value: 'new' as const, label: isAr ? 'حساب جديد' : 'New account' },
                  { value: 'existing' as const, label: isAr ? 'تفعيل على حسابي الحالي' : 'Activate on my current account' },
                ]).map((opt) => {
                  const selected = form.account_type === opt.value;
                  return (
                    <label key={opt.value} className={`payment-option min-w-0 ${selected ? 'payment-option-selected' : ''}`}>
                      <input
                        type="radio"
                        name="account_type"
                        value={opt.value}
                        checked={selected}
                        onChange={() => {
                          setForm({ ...form, account_type: opt.value });
                          clearFieldError('account_type');
                        }}
                        className="sr-only"
                      />
                      <span className="text-xs sm:text-sm">{opt.label}</span>
                      {selected && <span className="ms-auto shrink-0 text-accent" aria-hidden="true">✓</span>}
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-accent/35 bg-accent-pale px-4 py-3 text-sm font-semibold text-accent-bright">
                <span aria-hidden="true">✓</span>
                <span>
                  {fulfillmentType === 'new_only'
                    ? isAr ? 'حساب جديد' : 'New account'
                    : isAr ? 'تفعيل على حسابي الحالي' : 'Activate on my current account'}
                </span>
              </div>
            )}
            {fieldErrors.account_type && <p id="account_type-error" role="alert" className="field-error-text">{fieldErrors.account_type}</p>}
          </fieldset>

          <fieldset data-checkout-field="payment_method" aria-describedby={fieldErrors.payment_method ? 'payment_method-error' : undefined}>
            <legend className="text-sm font-medium text-ink">
              {isAr ? 'طريقة الدفع' : 'Payment method'} <span className="text-danger" aria-hidden="true">*</span>
            </legend>
            {enabledMethods.length === 0 ? (
              <p role="alert" className="mt-2 rounded-xl border border-danger/30 bg-danger-bg p-3 text-sm font-medium text-danger">
                {isAr ? 'مفيش طرق دفع متاحة حالياً. كلّم الدعم.' : 'No payment methods are currently available. Please contact support.'}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:gap-3">
                {enabledMethods.map((method) => {
                  const selected = form.payment_method === method;
                  return (
                    <label key={method} className={`payment-option min-w-0 ${selected ? 'payment-option-selected' : ''}`}>
                      <input
                        type="radio"
                        name="payment_method"
                        value={method}
                        checked={selected}
                        onChange={() => { setForm({ ...form, payment_method: method }); clearFieldError('payment_method'); }}
                        className="sr-only"
                      />
                      <span className={`relative flex h-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F5F2EB] ring-1 ring-line ${method === 'instapay' ? 'w-14 px-1' : 'w-8'} ${selected ? 'shadow-sm' : ''}`}>
                        <Image
                          src={method === 'instapay' ? '/payment/instapay-logo.png' : '/payment/telda-icon.png'}
                          alt=""
                          aria-hidden="true"
                          width={method === 'instapay' ? 129 : 96}
                          height={method === 'instapay' ? 23 : 96}
                          className={method === 'instapay' ? 'h-auto w-full object-contain' : 'h-full w-full object-cover'}
                        />
                      </span>
                      <span className="truncate whitespace-nowrap">{PAYMENT_METHOD_LABEL[method]}</span>
                      {selected && <span className="ms-auto shrink-0 text-accent" aria-hidden="true">✓</span>}
                    </label>
                  );
                })}
              </div>
            )}
            {fieldErrors.payment_method && <p id="payment_method-error" role="alert" className="field-error-text">{fieldErrors.payment_method}</p>}
          </fieldset>

          <div data-checkout-field="terms_accepted" className={`rounded-xl border p-4 ${fieldErrors.terms_accepted ? 'border-danger/30 bg-danger-bg' : 'border-line bg-recessed/40'}`}>
            <label className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-ink">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => { setTermsAccepted(e.target.checked); clearFieldError('terms_accepted'); }}
                className="mt-1 h-4 w-4 accent-accent"
                aria-invalid={Boolean(fieldErrors.terms_accepted)}
                aria-describedby={fieldErrors.terms_accepted ? 'terms_accepted-error' : undefined}
              />
              <span>
                {isAr ? (
                  <>
                    أوافق على <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">الشروط</a> و{' '}
                    <a href="/legal/refund-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">سياسة الاسترجاع</a> و{' '}
                    <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">سياسة الخصوصية</a> الخاصة بـ Payly.
                  </>
                ) : (
                  <>
                    I agree to Payly&apos;s <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">Terms</a>,{' '}
                    <a href="/legal/refund-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">Refund Policy</a>, and{' '}
                    <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">Privacy Policy</a>.
                  </>
                )}
              </span>
            </label>
            {fieldErrors.terms_accepted && <p id="terms_accepted-error" role="alert" className="field-error-text">{fieldErrors.terms_accepted}</p>}
          </div>
        </div>

        {appliedCoupon && (
          <div className="mt-5 space-y-2 rounded-xl border border-accent/35 bg-accent-pale/35 p-4 text-sm tabular">
            <div className="flex items-center justify-between gap-3 text-ink-soft">
              <span>{isAr ? 'السعر الأصلي' : 'Original price'}</span>
              <span className="line-through text-ink-muted">{formatEGP(appliedCoupon.subtotal, locale)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 font-medium text-accent">
              <span>
                {isAr ? 'الخصم' : 'Discount'} ({appliedCoupon.code}
                {appliedCoupon.discountType === 'percent' && appliedCoupon.discountValue
                  ? ` · -${appliedCoupon.discountValue}%`
                  : ''}
                )
              </span>
              <span>−{formatEGP(appliedCoupon.discount, locale)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-accent/25 pt-2 text-base font-bold text-ink">
              <span>{isAr ? 'الإجمالي النهائي' : 'Final total'}</span>
              <span className="text-accent-bright">{formatEGP(appliedCoupon.total, locale)}</span>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-5 rounded-lg border border-danger/20 bg-danger-bg px-4 py-3 text-sm font-medium text-danger">
            {error}
          </div>
        )}

        <button type="submit" disabled={submitting || enabledMethods.length === 0} className="btn-primary mt-6 w-full py-3 disabled:opacity-60">
          {submitting ? (
            <><span className="me-2 h-4 w-4 animate-spin rounded-full border-2 border-on-accent/35 border-t-on-accent" />{isAr ? 'جاري إنشاء الطلب…' : 'Placing order…'}</>
          ) : (
            <>{isAr ? 'كمّل لبيانات التحويل' : 'Continue to manual payment'}</>
          )}
        </button>
        <p className="mt-3 text-center text-[10px] leading-4 text-ink-soft">
          {isAr
            ? 'الدفع بالجنيه المصري عبر InstaPay أو Telda بس. مفيش كارت أو محفظة أو سحب تلقائي على Payly.'
            : 'You will pay in EGP by InstaPay or Telda. No card, wallet, or automatic payment is used on Payly.'}
        </p>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  required = false,
  optional = false,
  optionalLabel = 'Optional',
  hint,
  children,
}: {
  id: CheckoutField;
  label: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  optionalLabel?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-checkout-field={id}>
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium text-ink">
        <span>{label}</span>
        {required && <span className="text-danger" aria-hidden="true">*</span>}
        {optional && <span className="rounded-full bg-paper-dim px-2 py-0.5 text-[10px] font-semibold text-ink-soft">{optionalLabel}</span>}
      </label>
      <div className="mt-2">{children}</div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error-text">
          <span aria-hidden="true">●</span> {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[11px] leading-4 text-ink-soft">{hint}</p>
      ) : null}
    </div>
  );
}
