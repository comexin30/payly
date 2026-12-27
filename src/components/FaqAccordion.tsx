'use client';

import { useState } from 'react';

const FAQ_ITEMS = [
  {
    id: 'safety-password',
    question: 'Is this safe for my account / do you need my password?',
    answer:
      'For New account orders, we prepare and deliver ready-to-use subscription access—you never share any personal password. For Activate on my current account orders, we use official invite links or guided activation wherever possible and never request your password unless a specific app requires manual setup. Whenever a product supports both options, you can pick whichever you prefer.',
  },
  {
    id: 'verification-time',
    question: 'How long does manual verification take?',
    answer:
      'Most transfers are reviewed and confirmed within 15–30 minutes during working hours (12 PM – 12 AM Cairo time). After you submit your InstaPay or Telda reference number, you can follow every update live on your order tracking page.',
  },
  {
    id: 'stops-working',
    question: 'What happens if my subscription stops working early?',
    answer:
      'Reach out on WhatsApp or through the Support page with your order number right away. Our team checks the order and arranges a fix, replacement, or eligible refund in line with our Refund Policy.',
  },
  {
    id: 'auto-charge',
    question: 'Will I be auto-charged next month?',
    answer:
      'Never. Payly only accepts one-time manual transfers in EGP via InstaPay or Telda. We never store a credit or debit card and never auto-renew any subscription.',
  },
  {
    id: 'payment-methods',
    question: 'Which payment methods are accepted (InstaPay, Telda, etc.)?',
    answer:
      'We currently accept manual EGP transfers via InstaPay and Telda. You see the exact fixed EGP total and verified recipient details before you transfer.',
  },
];

export function FaqAccordion() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section id="faq" className="container-page py-12 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-start">
        <div>
          <p className="section-kicker">Questions &amp; answers</p>
          <h2 className="section-title mt-1.5">Frequently asked questions</h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-ink-soft">
            Clear details on how manual verification, account access, and local EGP payments work on Payly.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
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
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className={`text-sm font-semibold transition ${isOpen ? 'text-accent-bright' : 'text-ink'}`}>
                    {item.question}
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
                    {item.answer}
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
