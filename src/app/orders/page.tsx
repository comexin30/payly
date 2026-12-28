import { OrderLookupForm } from '@/components/OrderLookupForm';
import { getServerLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Track your order', robots: { index: false, follow: false } };

export default async function OrdersLookupPage() {
  const locale = await getServerLocale();
  const isAr = locale === 'ar';

  return (
    <div className="container-page py-12 text-center">
      <h1 className="page-title">{isAr ? 'تتبع طلبك' : 'Track your order'}</h1>
      <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft">
        {isAr
          ? 'اكتب رقم الطلب والإيميل اللي استخدمته وقت الطلب عشان تشوف حالته.'
          : 'Enter your order number and the email you used at checkout to see its status.'}
      </p>
      <OrderLookupForm />
    </div>
  );
}
