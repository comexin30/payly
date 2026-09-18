'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/account/dashboard', label: 'Dashboard' },
  { href: '/account/dashboard/orders', label: 'Orders' },
  { href: '/account/dashboard/support', label: 'Support' },
  { href: '/account/dashboard/settings', label: 'Settings' },
];
export function AccountSidebarLinks(){
  const pathname=usePathname();
  return <nav aria-label="Account" className="mt-3 space-y-1">{LINKS.map(link=>{const active=link.href==='/account/dashboard'?pathname===link.href:pathname.startsWith(link.href);return <Link key={link.href} href={link.href} aria-current={active?'page':undefined} className={`block rounded-md px-3 py-2.5 text-xs font-semibold transition ${active?'bg-purple-pale text-purple':'text-ink-soft hover:bg-purple-pale hover:text-purple'}`}>{link.label}</Link>})}</nav>;
}
