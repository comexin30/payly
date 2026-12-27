import { OrderStatus, ORDER_STATUS_LABEL } from '@/lib/types';
import clsx from 'clsx';

const STYLES: Record<OrderStatus, string> = {
  pending_payment: 'border-line bg-recessed text-ink-soft',
  payment_verification: 'border-gold/25 bg-gold-light text-gold',
  payment_confirmed: 'border-status-blue/20 bg-status-blue-bg text-status-blue',
  processing: 'border-status-blue/20 bg-status-blue-bg text-status-blue',
  fulfilled: 'border-accent bg-accent text-white',
  completed: 'border-ink bg-ink text-white',
  cancelled: 'border-danger/20 bg-danger-bg text-danger',
  refunded: 'border-danger/20 bg-danger-bg text-danger',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        STYLES[status]
      )}
    >
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
