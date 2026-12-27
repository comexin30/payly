'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/account/dashboard', label: 'Dashboard' },
  { href: '/account/dashboard/orders', label: 'Orders' },
  { href: '/account/dashboard/support', label: 'Support' },
  { href: '/account/dashboard/settings', label: 'Settings' },
];

export function AccountSidebarLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="mt-2 space-y-0.5">
      {LINKS.map((link) => {
        const active = link.href === '/account/dashboard' ? pathname === link.href : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={`block rounded-lg px-3 py-2 text-xs font-medium transition ${
              active ? 'bg-accent-pale font-semibold text-accent-ink' : 'text-ink-soft hover:bg-recessed/70 hover:text-ink'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
