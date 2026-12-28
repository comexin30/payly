import { OrderStatus } from '@/lib/types';
import { translateOrderStatus } from '@/lib/i18n/messages';
import type { Locale } from '@/lib/i18n/types';
import clsx from 'clsx';

const STYLES: Record<OrderStatus, string> = {
  pending_payment: 'border-line bg-recessed text-ink-soft',
  payment_verification: 'border-gold/35 bg-gold-light text-gold',
  payment_confirmed: 'border-status-blue/30 bg-status-blue-bg text-status-blue',
  processing: 'border-status-blue/30 bg-status-blue-bg text-status-blue',
  fulfilled: 'border-accent bg-accent text-on-accent font-semibold',
  completed: 'border-status-green/35 bg-status-green-bg text-status-green',
  cancelled: 'border-danger/30 bg-danger-bg text-danger',
  refunded: 'border-danger/30 bg-danger-bg text-danger',
};

export function StatusBadge({ status, locale = 'en' }: { status: OrderStatus; locale?: Locale }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        STYLES[status]
      )}
    >
      {translateOrderStatus(status, locale)}
    </span>
  );
}
