import Link from 'next/link';

export const metadata = {
  title: 'Secure order tracking',
  robots: { index: false, follow: false },
};

export default async function LegacyOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  return (
    <div className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-xl premium-panel p-6 sm:p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-pale text-2xl">🔒</div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Use secure order tracking</h1>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          For privacy, Payly no longer accepts customer emails in order URLs. Look up order <strong className="text-ink">{orderNumber}</strong> through the secure tracking form instead.
        </p>
        <Link href="/orders" className="btn-primary mt-6">Track my order</Link>
      </div>
    </div>
  );
}
