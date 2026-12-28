import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AccountLogoutButton } from '@/components/account/AccountLogoutButton';
import { AccountSidebarLinks } from '@/components/account/AccountSidebarLinks';
import { getServerLocale } from '@/lib/i18n/server';

export default async function AccountDashboardLayout({ children }: { children: React.ReactNode }) {
  const [supabase, locale] = await Promise.all([createClient(), getServerLocale()]);
  const isAr = locale === 'ar';
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account/login');
  if (!user.email_confirmed_at) redirect('/account/login?error=unverified');

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="grid gap-5 lg:grid-cols-[200px_1fr]">
        <aside className="card h-fit p-3">
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent">
              {(user.email?.[0] ?? 'U').toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">{isAr ? 'حسابي' : 'My account'}</p>
              <p className="truncate text-[11px] text-ink-soft" dir="ltr">{user.email}</p>
            </div>
          </div>
          <AccountSidebarLinks />
          <div className="mt-3 border-t border-line px-2.5 pt-3"><AccountLogoutButton /></div>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
