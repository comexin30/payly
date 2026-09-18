const POINTS = [
  { label: 'Local EGP payment', detail: 'InstaPay or Telda — no card or international payment method needed.' },
  { label: 'Manually verified', detail: 'Every payment is checked by a person before an order is fulfilled.' },
  { label: 'Order tracking', detail: 'Follow your order from payment to delivery with a status page.' },
];

export function TrustBar() {
  return (
    <div className="border-y border-line bg-paper-dim">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-3">
        {POINTS.map((point) => (
          <div key={point.label}>
            <p className="font-medium text-ink">{point.label}</p>
            <p className="mt-1 text-sm text-ink-soft">{point.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
