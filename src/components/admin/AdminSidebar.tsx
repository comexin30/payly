'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoutButton } from './LogoutButton';
import { PaylyWordmark } from '@/components/PaylyWordmark';

const LINKS = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: '▦' },
  { href: '/admin/dashboard/orders', label: 'Orders', icon: '▣' },
  { href: '/admin/dashboard/products', label: 'Products', icon: '◈' },
  { href: '/admin/dashboard/inbox', label: 'Live Chat', icon: '✉' },
  { href: '/admin/dashboard/support', label: 'Support Tickets', icon: '?' },
  { href: '/admin/dashboard/reviews', label: 'Reviews', icon: '★' },
  { href: '/admin/dashboard/coupons', label: 'Coupons', icon: '%' },
  { href: '/admin/dashboard/analytics', label: 'Analytics', icon: '↗' },
  { href: '/admin/dashboard/settings', label: 'Settings', icon: '⚙' },
];

export function AdminSidebar({ email }: { email: string }) {
  const pathname = usePathname();
  return (
    <aside className="vault-panel w-full shrink-0 overflow-hidden rounded-2xl text-ink lg:w-[220px]">
      <div className="border-b border-line p-5">
        <PaylyWordmark variant="gold" className="h-6 w-auto" />
        <p className="mt-1.5 text-[11px] font-medium text-ink-muted">Operations</p>
      </div>
      <nav aria-label="Admin" className="space-y-0.5 p-2.5">
        {LINKS.map((link) => {
          const active = link.href === '/admin/dashboard' ? pathname === link.href : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'border-accent bg-accent-pale font-semibold text-accent-bright'
                  : 'border-transparent text-ink-soft hover:bg-recessed/70 hover:text-ink'
              }`}
            >
              <span aria-hidden="true" className="w-4 text-center">{link.icon}</span>
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-line p-4">
        <p className="truncate text-[11px] text-ink-muted">{email}</p>
        <div className="mt-1.5"><LogoutButton /></div>
      </div>
    </aside>
  );
}
