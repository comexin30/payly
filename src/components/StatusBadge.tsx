import { OrderStatus, ORDER_STATUS_LABEL } from '@/lib/types';
import clsx from 'clsx';

const STYLES: Record<OrderStatus, string> = {
  pending_payment: 'bg-paper-dim text-ink-soft',
  payment_verification: 'bg-gold/15 text-gold',
  payment_confirmed: 'bg-emerald/15 text-emerald-dark',
  processing: 'bg-emerald/15 text-emerald-dark',
  fulfilled: 'bg-emerald text-white',
  completed: 'bg-emerald-dark text-white',
  cancelled: 'bg-danger/10 text-danger',
  refunded: 'bg-danger/10 text-danger',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-sm px-2.5 py-1 text-xs font-medium',
        STYLES[status]
      )}
    >
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
