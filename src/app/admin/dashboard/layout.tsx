import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/auth';
import { AdminSidebar } from '@/components/admin/AdminSidebar';

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <AdminSidebar email={session.email} />
        <div className="card min-w-0 p-5 sm:p-7">{children}</div>
      </div>
    </div>
  );
}
