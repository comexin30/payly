import Link from 'next/link';
import { getSettings } from '@/lib/settings';
import { SupportForm } from '@/components/SupportForm';
import { OpenChatButton } from '@/components/OpenChatButton';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  const [settings, locale] = await Promise.all([getSettings(), getServerLocale()]);
  const isAr = locale === 'ar';

  return (
    <div className="container-page py-12 sm:py-14">
      <p className="section-kicker">{isAr ? 'مركز المساعدة' : 'Help desk'}</p>
      <h1 className="page-title mt-1.5">{isAr ? 'الدعم' : 'Support'}</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-ink-soft">
        {isAr
          ? 'عندك سؤال عن طلب، حساب رقمي، اشتراك، أو شحن لعبة؟ كلّمنا من الدردشة المباشرة أو الإيميل أو نموذج الدعم اللي تحت.'
          : 'Have a question about an order, subscription, account, or top-up? Reach us through live chat, email, or the form below.'}
      </p>

      <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
        <OpenChatButton view="chat" className="card premium-card p-5 text-start">
          <p className="text-sm font-semibold text-ink">{isAr ? 'دردشة مباشرة' : 'Live chat'}</p>
          <p className="mt-1.5 text-sm font-medium text-accent">
            {isAr ? 'افتح المحادثة الفورية مع فريق الدعم' : 'Chat directly with our support team'}
          </p>
        </OpenChatButton>
        {settings.support_email && (
          <a href={`mailto:${settings.support_email}`} className="card premium-card p-5">
            <p className="text-sm font-semibold text-ink">{isAr ? 'الإيميل' : 'Email'}</p>
            <p className="mt-1.5 break-all text-sm font-medium text-accent" dir="ltr">{settings.support_email}</p>
          </a>
        )}
      </div>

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
