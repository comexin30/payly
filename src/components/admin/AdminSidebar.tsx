'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoutButton } from './LogoutButton';

const LINKS = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: '▦' },
  { href: '/admin/dashboard/orders', label: 'Orders', icon: '▣' },
  { href: '/admin/dashboard/products', label: 'Products', icon: '◈' },
  { href: '/admin/dashboard/support', label: 'Support Tickets', icon: '?' },
  { href: '/admin/dashboard/reviews', label: 'Reviews', icon: '★' },
  { href: '/admin/dashboard/coupons', label: 'Coupons', icon: '%' },
  { href: '/admin/dashboard/analytics', label: 'Analytics', icon: '↗' },
  { href: '/admin/dashboard/settings', label: 'Settings', icon: '⚙' },
];

export function AdminSidebar({ email }: { email: string }) {
  const pathname = usePathname();
  return (
    <aside className="w-full shrink-0 overflow-hidden rounded-2xl bg-[#18143d] text-white lg:w-[210px]">
      <div className="p-5"><p className="text-lg font-extrabold">Payly</p><p className="mt-0.5 text-[10px] text-white/45">Admin Dashboard</p></div>
      <nav aria-label="Admin" className="space-y-1 px-3 pb-4">
        {LINKS.map((link) => {
          const active = link.href === '/admin/dashboard' ? pathname === link.href : pathname.startsWith(link.href);
          return <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition ${active ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'}`}><span aria-hidden="true" className="w-4 text-center">{link.icon}</span>{link.label}</Link>;
        })}
      </nav>
      <div className="border-t border-white/10 p-4"><p className="truncate text-[10px] text-white/45">{email}</p><div className="mt-2"><LogoutButton /></div></div>
    </aside>
  );
}
