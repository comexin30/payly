import { OrderLookupForm } from '@/components/OrderLookupForm';

export const metadata = { title: 'Track your order', robots: { index: false, follow: false } };

export default function OrdersLookupPage() {
  return (
    <div className="container-page py-12 text-center">
      <h1 className="page-title">Track your order</h1>
      <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft">
        Enter your order number and the email you used at checkout to see its status.
      </p>
      <OrderLookupForm />
    </div>
  );
}
