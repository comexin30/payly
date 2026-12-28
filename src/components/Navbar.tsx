'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PaylyWordmark } from '@/components/PaylyWordmark';
import { useLocale } from '@/components/LocaleProvider';

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" strokeLinecap="round" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.5 19c.7-3.15 3-5 6.5-5s5.8 1.85 6.5 5" strokeLinecap="round" />
    </svg>
  );
}

export function Navbar({ brandName }: { brandName: string }) {
  const { locale, setLocale, isAdmin } = useLocale();
  const isAr = locale === 'ar';
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const pathname = usePathname();
  const open = openForPath === pathname;
  const menuId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const supabaseRef = useRef(createClient());

  const links = [
    { href: '/', label: isAr ? 'الرئيسية' : 'Home' },
    { href: '/services', label: isAr ? 'المتجر' : 'Store' },
    { href: '/support', label: isAr ? 'الدعم' : 'Support' },
  ];

  useEffect(() => {
    let mounted = true;
    const supabase = supabaseRef.current;

    supabase.auth.getUser().then(({ data }) => {
      if (mounted) {
        const confirmed = Boolean(data.user?.email_confirmed_at);
        setUserEmail(confirmed ? data.user?.email ?? null : null);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        const confirmed = Boolean(session?.user?.email_confirmed_at);
        setUserEmail(confirmed ? session?.user?.email ?? null : null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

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
    <header className="sticky top-0 z-40 border-b border-line bg-obsidian/90 backdrop-blur-md">
      <div className="container-page flex h-[68px] items-center justify-between gap-3 sm:gap-4">
        <Link
          href="/"
          className="group flex shrink-0 items-center transition hover:opacity-85"
          aria-label={isAr ? `${brandName} الرئيسية` : `${brandName} home`}
        >
          <PaylyWordmark variant="gold" className="h-7 w-auto" label={brandName} />
        </Link>

        <nav aria-label={isAr ? 'التنقل الرئيسي' : 'Main'} className="hidden h-full items-center gap-7 text-[13px] font-medium sm:flex">
          {links.map((link) => {
            const active = link.href === '/' ? pathname === '/' : pathname?.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full items-center transition after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:transition-opacity ${
                  active
                    ? 'font-semibold text-ink after:bg-accent after:opacity-100'
                    : 'text-ink-soft after:bg-accent after:opacity-0 hover:text-ink'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          {!isAdmin && (
            <button
              type="button"
              onClick={() => setLocale(isAr ? 'en' : 'ar')}
              aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-accent/35 bg-accent-pale/70 px-2.5 text-xs font-semibold text-accent-bright transition hover:border-accent hover:bg-accent hover:text-on-accent"
            >
              {isAr ? 'EN' : 'عربي'}
            </button>
          )}

          <Link
            href="/orders"
            aria-label={isAr ? 'تتبع طلبك' : 'Track an order'}
            className={`hidden items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition sm:inline-flex ${
              pathname?.startsWith('/orders')
                ? 'border-accent/40 bg-accent-pale/60 text-accent-ink'
                : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
            }`}
          >
            <SearchIcon />
            <span>{isAr ? 'تتبع طلبك' : 'Track order'}</span>
          </Link>

          {userEmail ? (
            <Link
              href="/account/dashboard"
              aria-label={isAr ? 'افتح حسابك' : 'Open your dashboard'}
              title={isAr ? `حسابي (${userEmail})` : `Dashboard (${userEmail})`}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-accent/35 bg-accent-pale text-accent-bright transition hover:bg-accent hover:text-on-accent"
            >
              <UserIcon />
              <span className="sr-only">{isAr ? 'حسابي' : 'Dashboard'}</span>
            </Link>
          ) : (
            <>
              <Link
                href="/account/login"
                className="hidden rounded-lg px-3 py-2 text-xs font-semibold text-ink-soft transition hover:bg-recessed/70 hover:text-ink sm:inline-flex"
              >
                {isAr ? 'دخول' : 'Sign in'}
              </Link>
              <Link
                href="/account/signup"
                className="btn-primary hidden px-3.5 py-2 text-xs sm:inline-flex"
              >
                {isAr ? 'حساب جديد' : 'Sign up'}
              </Link>
            </>
          )}

          <button
            ref={buttonRef}
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition hover:bg-recessed/60 sm:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? (isAr ? 'اقفل القائمة' : 'Close menu') : (isAr ? 'افتح القائمة' : 'Open menu')}
            onClick={() => setOpenForPath((v) => (v === pathname ? null : pathname))}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
              {open ? <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" /> : <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div id={menuId} ref={panelRef} className="border-t border-line bg-obsidian sm:hidden">
          <nav aria-label={isAr ? 'القائمة' : 'Mobile'} className="container-page flex flex-col gap-1 py-3 text-sm">
            {links.map((link) => {
              const active = link.href === '/' ? pathname === '/' : pathname?.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setOpenForPath(null)}
                  className={`rounded-lg px-3 py-2.5 font-medium transition ${
                    active ? 'bg-accent-pale font-semibold text-accent-ink' : 'text-ink-soft hover:bg-recessed/60 hover:text-ink'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/orders"
              aria-current={pathname === '/orders' ? 'page' : undefined}
              onClick={() => setOpenForPath(null)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium transition ${
                pathname === '/orders' ? 'bg-accent-pale font-semibold text-accent-ink' : 'text-ink-soft hover:bg-recessed/60 hover:text-ink'
              }`}
            >
              <SearchIcon />
              {isAr ? 'تتبع طلبك' : 'Track an order'}
            </Link>
            <div className="mt-2 border-t border-line pt-3">
              {userEmail ? (
                <Link href="/account/dashboard" onClick={() => setOpenForPath(null)} className="btn-dark w-full gap-2 py-2.5">
                  <UserIcon /> {isAr ? 'حسابي' : 'Dashboard'}
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/account/login" onClick={() => setOpenForPath(null)} className="btn-secondary py-2.5 text-xs">
                    {isAr ? 'دخول' : 'Sign in'}
                  </Link>
                  <Link href="/account/signup" onClick={() => setOpenForPath(null)} className="btn-primary py-2.5 text-xs">
                    {isAr ? 'حساب جديد' : 'Sign up'}
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
