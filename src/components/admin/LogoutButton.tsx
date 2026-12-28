'use client';

import { createClient } from '@/lib/supabase/client';

export function LogoutButton() {
  const supabase = createClient();

  return (
    <button
      onClick={async () => {
        await supabase.auth.signOut();
        window.location.assign('/admin/login');
      }}
      className="mt-2 text-xs text-danger hover:underline"
    >
      Sign out
    </button>
  );
}
