import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getProductBySlug } from '@/lib/products';
import { getSettings } from '@/lib/settings';
import { formatEGP } from '@/lib/format';
import { CheckoutForm } from '@/components/CheckoutForm';

export const metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ variant?: string; coupon?: string }> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [product, settings] = await Promise.all([getProductBySlug(slug), getSettings()]);
  if (!product) notFound();

  const variants = (product.variants ?? []).filter((variant) => variant.active);
  const selectedVariant = variants.find((variant) => variant.id === query.variant) ?? variants[0] ?? null;
  const price = selectedVariant?.price_egp ?? product.price_egp;
  const duration = selectedVariant?.duration ?? product.duration;
  const fulfillmentTime = selectedVariant?.fulfillment_time ?? product.fulfillment_time;

  return (
    <div className="container-page py-7 sm:py-10">
      <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold text-ink-soft animate-rise">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple text-white shadow-sm">1</span>
        <span className="hidden text-purple sm:inline">Details</span><span className="h-px w-8 bg-line" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white">2</span>
        <span className="hidden sm:inline">Payment</span><span className="h-px w-8 bg-line" />
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white">3</span>
        <span className="hidden sm:inline">Verification</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[.82fr_1.18fr] lg:items-start">
        <aside className="animate-rise-delay-1 lg:sticky lg:top-24">
          <div className="premium-panel overflow-hidden p-0">
            <div className="relative min-h-44 overflow-hidden bg-gradient-to-br from-[#3d1ca8] via-[#5b2be0] to-[#7c4dff] p-6 text-white">
              <div className="ambient-orb -right-16 -top-16 h-44 w-44 bg-[#b8e8ff]/25" />
              <div className="ambient-orb -bottom-20 -left-12 h-44 w-44 bg-[#ffb6e1]/20 animation-delay-2" />
              <p className="relative text-[10px] font-bold uppercase tracking-[0.2em] text-white/70">Secure manual checkout</p>
              <h1 className="relative mt-3 text-3xl font-extrabold tracking-tight">Complete your order</h1>
              <p className="relative mt-3 max-w-md text-sm leading-6 text-white/80">Pay in EGP using InstaPay or Telda. Your transfer is reviewed by a person before the subscription is fulfilled.</p>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-4">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-purple-pale to-[#eef7ff] ring-1 ring-purple/10">
                  {product.image_url ? <Image src={product.image_url} alt={product.name} fill sizes="64px" className="object-contain p-2.5" /> : <span className="text-2xl font-extrabold text-purple">{product.name.charAt(0)}</span>}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-extrabold text-ink">{product.name}</p>
                  {selectedVariant && <p className="mt-1 text-xs font-bold text-purple">{selectedVariant.name}</p>}
                  <p className="mt-1 text-xs text-ink-soft">{duration} · {fulfillmentTime}</p>
                  <p className="mt-1 text-lg font-extrabold text-purple">{formatEGP(price)}</p>
                </div>
              </div>

              {variants.length > 1 && <p className="mt-4 rounded-xl border border-purple/10 bg-purple-pale/45 px-3 py-2 text-[11px] leading-5 text-ink-soft">You selected <strong className="text-ink">{selectedVariant?.name}</strong>. To choose another plan, return to the product page.</p>}

              <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {[['EGP only', 'No currency conversion'], ['Manual check', 'Human payment review'], ['Trackable', 'Order status updates']].map(([title, detail], index) => (
                  <div key={title} className="rounded-xl border border-purple/10 bg-gradient-to-br from-white to-purple-pale/35 p-3 transition hover:-translate-y-0.5 hover:border-purple/20 hover:shadow-sm">
                    <span className="mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-purple-pale text-xs font-extrabold text-purple">{index + 1}</span>
                    <p className="text-xs font-bold text-ink">{title}</p><p className="mt-1 text-[10px] leading-4 text-ink-soft">{detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <CheckoutForm product={product} selectedVariant={selectedVariant} settings={settings} initialCoupon={query.coupon} />
      </div>
    </div>
  );
}
