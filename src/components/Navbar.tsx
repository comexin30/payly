'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Subscriptions' },
  { href: '/support', label: 'Support' },
];

function SearchIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4" strokeLinecap="round"/></svg>;
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.5 19c.7-3.15 3-5 6.5-5s5.8 1.85 6.5 5" strokeLinecap="round" />
    </svg>
  );
}

export function Navbar({ brandName }: { brandName: string }) {
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const pathname = usePathname();
  const open = openForPath === pathname;
  const router = useRouter();
  const menuId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const supabaseRef = useRef(createClient());

  useEffect(() => {
    let mounted = true;
    const supabase = supabaseRef.current;

    supabase.auth.getUser().then(({ data }) => {
      if (mounted) setUserEmail(data.user?.email ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setUserEmail(session?.user?.email ?? null);
      router.refresh();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpenForPath(null); buttonRef.current?.focus(); }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && e.target !== buttonRef.current) setOpenForPath(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.removeEventListener('pointerdown', onPointerDown); };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4 lg:px-6">
      <div className="mx-auto w-full max-w-[1320px] rounded-[24px] border border-white/[0.65] bg-[linear-gradient(135deg,rgba(37,14,100,.9),rgba(84,38,206,.9),rgba(52,119,218,.82))] text-white shadow-[0_18px_42px_rgba(31,16,92,.18)] backdrop-blur-xl">
        <div className="container-page flex h-[76px] items-center justify-between gap-4 px-5 sm:px-6">
          <Link href="/" className="group flex items-center gap-3 transition hover:opacity-95" aria-label={`${brandName} home`}>
            <div className="relative h-11 w-[138px] overflow-hidden rounded-xl ring-1 ring-white/[0.12] shadow-[0_8px_22px_rgba(13,10,42,.18)]">
              <Image src="/payly-brand-logo.png" alt={brandName} fill priority className="object-cover" sizes="138px" />
            </div>
            <div className="hidden xl:block">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/60">Premium app subscriptions</p>
              <p className="text-sm text-white/[0.82]">Pay locally in EGP</p>
            </div>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.08] p-1 text-[12px] font-semibold sm:flex">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-4 py-2 transition ${active ? 'bg-white text-[#41209f] shadow-sm' : 'text-white/[0.74] hover:bg-white/10 hover:text-white'}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/orders" aria-label="Track an order" className="hidden h-10 w-10 items-center justify-center rounded-full border border-white/[0.16] bg-white/10 text-white transition hover:-translate-y-0.5 hover:bg-white/[0.16] sm:flex"><SearchIcon /></Link>

            {userEmail ? (
              <Link
                href="/account/dashboard"
                aria-label="Open your dashboard"
                title={`Dashboard${userEmail ? ` · ${userEmail}` : ''}`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/[0.14] text-white shadow-sm transition hover:bg-white/[0.24] hover:scale-[1.03]"
              >
                <UserIcon />
                <span className="sr-only">Dashboard</span>
              </Link>
            ) : (
              <>
                <Link href="/account/login" className="hidden rounded-full border border-white/[0.16] bg-white/10 px-4 py-2.5 text-xs font-semibold transition hover:-translate-y-0.5 hover:bg-white/[0.15] sm:inline-flex">Login</Link>
                <Link href="/account/signup" className="hidden rounded-full bg-white px-4 py-2.5 text-xs font-bold text-[#4520aa] shadow-md transition hover:-translate-y-0.5 hover:shadow-lg sm:inline-flex">Sign Up</Link>
              </>
            )}

            <button ref={buttonRef} type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] sm:hidden" aria-expanded={open} aria-controls={menuId} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpenForPath((v) => (v === pathname ? null : pathname))}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">{open ? <path d="M6 6l12 12M18 6 6 18"/> : <path d="M4 7h16M4 12h16M4 17h16"/>}</svg>
            </button>
          </div>
        </div>

        {open && (
          <div id={menuId} ref={panelRef} className="overflow-hidden rounded-b-[24px] border-t border-white/10 bg-[#35158f]/95 sm:hidden">
            <nav aria-label="Mobile" className="container-page flex flex-col py-3 text-sm">
              {LINKS.map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpenForPath(null)}
                    className={`rounded-xl px-3 py-3 ${active ? 'bg-white/[0.12] font-bold text-white' : 'text-white/[0.85]'}`}
                  >
                    {link.label}
                  </Link>
                );
              })}
              <Link
                href="/orders"
                aria-current={pathname === '/orders' ? 'page' : undefined}
                onClick={() => setOpenForPath(null)}
                className={`flex items-center gap-2 rounded-xl px-3 py-3 ${pathname === '/orders' ? 'bg-white/[0.12] font-bold text-white' : 'text-white/[0.85]'}`}
              >
                <SearchIcon />
                Track an order
              </Link>
              {userEmail ? (
                <Link href="/account/dashboard" onClick={() => setOpenForPath(null)} className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 font-bold text-[#4b20bb]">
                  <UserIcon /> Dashboard
                </Link>
              ) : (
                <>
                  <Link href="/account/login" onClick={() => setOpenForPath(null)} className="mt-3 rounded-xl bg-white/10 px-4 py-3 text-center">Login</Link>
                  <Link href="/account/signup" onClick={() => setOpenForPath(null)} className="mt-2 rounded-xl bg-white px-4 py-3 text-center font-bold text-[#4b20bb]">Sign Up</Link>
                </>
              )}
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
