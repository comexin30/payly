const POINTS = [
  { label: 'Local EGP payment', detail: 'InstaPay or Telda — no card or international payment method needed.' },
  { label: 'Manually verified', detail: 'Every payment is checked by a person before an order is fulfilled.' },
  { label: 'Order tracking', detail: 'Follow your order from payment to delivery with a status page.' },
];

export function TrustBar() {
  return (
    <div className="border-y border-line bg-recessed/50">
      <div className="container-page grid divide-y divide-line py-8 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:py-10">
        {POINTS.map((point, index) => (
          <div key={point.label} className={index === 0 ? 'pb-6 sm:pb-0 sm:pr-8' : index === 1 ? 'py-6 sm:px-8 sm:py-0' : 'pt-6 sm:pl-8 sm:pt-0'}>
            <p className="text-sm font-semibold text-ink">{point.label}</p>
            <p className="mt-1.5 text-sm leading-6 text-ink-soft">{point.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
