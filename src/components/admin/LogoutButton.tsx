'use client';

import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function LogoutButton() {
  const router = useRouter();
  const supabase = createClient();

  return (
    <button
      onClick={async () => {
        await supabase.auth.signOut();
        router.push('/admin/login');
        router.refresh();
      }}
      className="mt-2 text-xs text-danger hover:underline"
    >
      Sign out
    </button>
  );
}
