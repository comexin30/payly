'use client';

import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/LocaleProvider';

export function AccountLogoutButton() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const supabase = createClient();

  return (
    <button
      onClick={async () => {
        await supabase.auth.signOut();
        window.location.assign('/account/login');
      }}
      className="text-xs text-danger hover:underline"
    >
      {isAr ? 'تسجيل الخروج' : 'Sign out'}
    </button>
  );
}
