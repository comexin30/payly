'use client';

import { useState } from 'react';
import { useLocale } from '@/components/LocaleProvider';

const FAQ_ITEMS = [
  {
    id: 'safety-password',
    en: {
      question: 'Is this safe for my account / do you need my password?',
      answer:
        'For New account orders, we prepare and deliver ready-to-use access—you never share any personal password. For Activate on my current account orders and in-game top-ups, we use official invite links, player IDs, or guided activation wherever possible and never request your password unless a specific product requires manual setup.',
    },
    ar: {
      question: 'الموضوع آمن على حسابي؟ وهل هتحتاجوا الباسورد بتاعي؟',
      answer:
        'في طلبات "حساب جديد"، بنجهزلك حساب جاهز وتستلم بياناته فوراً من غير ما تشارك باسوردك الشخصي خالص. وفي طلبات التفعيل على حسابك الحالي أو شحن الألعاب، بنشتغل بروابط دعوة رسمية أو معرّف اللاعب (Player ID) ومش بنطلب الباسورد إلا لو منتج معين بيحتاج تفعيل يدوي.',
    },
  },
  {
    id: 'verification-time',
    en: {
      question: 'How long does manual verification take?',
      answer:
        'Most transfers are reviewed and confirmed within 15–30 minutes during working hours (12 PM – 12 AM Cairo time). After you submit your InstaPay or Telda reference number, you can follow every update live on your order tracking page.',
    },
    ar: {
      question: 'مراجعة التحويل بتاخد وقت قد إيه؟',
      answer:
        'في أغلب الأوقات التحويل بيتراجع ويتأكد في خلال 15 إلى 30 دقيقة أثناء مواعيد العمل (من 12 الظهر لحد 12 بالليل بتوقيت القاهرة). وأول ما تبعت رقم مرجع InstaPay أو Telda تقدر تتابع حالة طلبك خطوة بخطوة.',
    },
  },
  {
    id: 'stops-working',
    en: {
      question: 'What happens if my product or order stops working early?',
      answer:
        'Message us in Live Chat or through the Support page with your order number right away. Our team checks the order and arranges a fix, replacement, or eligible refund in line with our Refund Policy.',
    },
    ar: {
      question: 'إيه اللي بيحصل لو المنتج أو الاشتراك وقف قبل ميعاده؟',
      answer:
        'كلّمنا فوراً على الدردشة المباشرة أو من صفحة الدعم ومعاك رقم طلبك. فريقنا بيراجع الطلب وبيحل المشكلة أو يعوّضك ببديل أو استرجاع للمبلغ حسب سياسة الاسترجاع.',
    },
  },
  {
    id: 'auto-charge',
    en: {
      question: 'Will I be auto-charged next month?',
      answer:
        'Never. Payly only accepts one-time manual transfers in EGP via InstaPay or Telda. We never store a credit or debit card and never auto-renew any order.',
    },
    ar: {
      question: 'هل هيتخصم مني تلقائي الشهر الجاي؟',
      answer:
        'أبداً. Payly بيقبل بس تحويلات يدوية لمرة واحدة بالجنيه عبر InstaPay أو Telda. مش بنحفظ بيانات أي كارت ومفيش أي تجديد تلقائي.',
    },
  },
  {
    id: 'payment-methods',
    en: {
      question: 'Which payment methods are accepted (InstaPay, Telda, etc.)?',
      answer:
        'We currently accept manual EGP transfers via InstaPay and Telda for all subscriptions, accounts, in-game top-ups, and gift cards. You see the exact fixed EGP total and verified recipient details before you transfer.',
    },
    ar: {
      question: 'إيه طرق الدفع المتاحة عندكم (InstaPay، Telda، إلخ)؟',
      answer:
        'حالياً بنقبل التحويلات اليدوية بالجنيه المصري عن طريق InstaPay و Telda لكل الاشتراكات والحسابات الرقمية وشحن الألعاب وبطاقات الهدايا. وبتشوف المبلغ النهائي الثابت وبيانات المستلم قبل ما تحوّل.',
    },
  },
];

export function FaqAccordion() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section id="faq" className="container-page py-12 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-start">
        <div>
          <p className="section-kicker">{isAr ? 'أسئلة شائعة' : 'Questions & answers'}</p>
          <h2 className="section-title mt-1.5">
            {isAr ? 'الأسئلة اللي بتتكرر' : 'Frequently asked questions'}
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-ink-soft">
            {isAr
              ? 'إجابات واضحة عن الأمان، وقت المراجعة، وطريقة الدفع بالجنيه على Payly.'
              : 'Clear details on how manual verification, account access, and local EGP payments work on Payly.'}
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const copy = isAr ? item.ar : item.en;
            return (
              <div
                key={item.id}
                className={`rounded-xl border transition ${
                  isOpen
                    ? 'border-accent/40 bg-surface shadow-card'
                    : 'border-line bg-surface/75 hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${item.id}`}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start"
                >
                  <span className={`text-sm font-semibold transition ${isOpen ? 'text-accent-bright' : 'text-ink'}`}>
                    {copy.question}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-sm transition ${
                      isOpen
                        ? 'rotate-45 border-accent/40 bg-accent-pale text-accent-bright'
                        : 'border-line bg-recessed text-ink-soft'
                    }`}
                  >
                    +
                  </span>
                </button>
                {isOpen && (
                  <div
                    id={`faq-panel-${item.id}`}
                    className="border-t border-line px-5 py-4 text-sm leading-6 text-ink-soft"
                  >
                    {copy.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
