import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AccountLogoutButton } from '@/components/account/AccountLogoutButton';
import { AccountSidebarLinks } from '@/components/account/AccountSidebarLinks';

export default async function AccountDashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account/login');

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="grid gap-5 lg:grid-cols-[190px_1fr]">
        <aside className="card h-fit p-3">
          <div className="flex items-center gap-3 px-3 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple text-xs font-bold text-white">{(user.email?.[0] ?? 'U').toUpperCase()}</div>
            <div className="min-w-0"><p className="text-xs font-bold">My Account</p><p className="truncate text-[10px] text-ink-soft">{user.email}</p></div>
          </div>
          <AccountSidebarLinks />
          <div className="mt-3 border-t border-line px-3 pt-3"><AccountLogoutButton /></div>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
