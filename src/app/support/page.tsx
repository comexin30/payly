import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { SupportForm } from '@/components/SupportForm';
import { whatsappHref } from '@/lib/whatsapp';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  const isAr = locale === 'ar';
  const wa = whatsappHref(
    settings.support_whatsapp,
    isAr ? 'أهلاً Payly، محتاج مساعدة بخصوص طلب أو منتج.' : 'Hi Payly, I need help with an order or product.'
  );

  return (
    <div className="container-page py-12 sm:py-14">
      <p className="section-kicker">{isAr ? 'مركز المساعدة' : 'Help desk'}</p>
      <h1 className="page-title mt-1.5">{isAr ? 'الدعم' : 'Support'}</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-ink-soft">
        {isAr
          ? 'عندك سؤال عن طلب، حساب رقمي، اشتراك، أو شحن لعبة؟ كلّمنا من القنوات اللي تحت أو الدردشة المباشرة.'
          : 'Have a question about an order, subscription, account, or top-up? Use a channel below, live chat, or send us a message.'}
      </p>

      {(wa || settings.support_email) && (
        <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="card premium-card p-5">
              <p className="text-sm font-semibold text-ink">{isAr ? 'واتساب' : 'WhatsApp'}</p>
              <p className="mt-1.5 text-sm font-medium text-accent tabular" dir="ltr">{settings.support_whatsapp}</p>
            </a>
          )}
          {settings.support_email && (
            <a href={`mailto:${settings.support_email}`} className="card premium-card p-5">
              <p className="text-sm font-semibold text-ink">{isAr ? 'الإيميل' : 'Email'}</p>
              <p className="mt-1.5 break-all text-sm font-medium text-accent" dir="ltr">{settings.support_email}</p>
            </a>
          )}
        </div>
      )}

      {!wa && !settings.support_email && (
        <div className="mt-8 max-w-lg rounded-xl border border-line bg-recessed/60 p-4 text-sm text-ink-soft">
          {isAr
            ? 'قنوات التواصل المباشر غير متاحة مؤقتاً. تقدر تستخدم نموذج الدعم تحت.'
            : 'Direct contact channels are temporarily unavailable. You can still use the support form below.'}
        </div>
      )}

      <SupportForm />
      <p className="mt-8 text-sm text-ink-soft">
        {isAr ? 'جهّز رقم طلبك — هتلاقيه في ' : 'Have your order number ready — you can find it on your '}
        <Link href="/orders" className="font-semibold text-accent hover:underline">
          {isAr ? 'صفحة تتبع الطلب' : 'order status page'}
        </Link>
        .
      </p>
    </div>
  );
}
