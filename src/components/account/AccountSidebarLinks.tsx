'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale } from '@/components/LocaleProvider';

export function AccountSidebarLinks() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const pathname = usePathname();

  const links = [
    { href: '/account/dashboard', label: isAr ? 'لوحة التحكم' : 'Dashboard' },
    { href: '/account/dashboard/orders', label: isAr ? 'طلباتي' : 'Orders' },
    { href: '/account/dashboard/support', label: isAr ? 'الدعم' : 'Support' },
    { href: '/account/dashboard/settings', label: isAr ? 'الإعدادات' : 'Settings' },
  ];

  return (
    <nav aria-label={isAr ? 'الحساب' : 'Account'} className="mt-2 space-y-0.5">
      {links.map((link) => {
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
