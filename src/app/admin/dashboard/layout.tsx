import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/auth';
import { AdminSidebar } from '@/components/admin/AdminSidebar';

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');

  return (
    <div className="container-page py-5 sm:py-7">
      <div className="grid gap-5 lg:grid-cols-[210px_1fr]">
        <AdminSidebar email={session.email} />
        <div className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-card sm:p-7">{children}</div>
      </div>
    </div>
  );
}
