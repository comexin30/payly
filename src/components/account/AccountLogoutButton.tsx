'use client';

import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/LocaleProvider';

export function AccountLogoutButton() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';
  const router = useRouter();
  const supabase = createClient();

  return (
    <button
      onClick={async () => {
        await supabase.auth.signOut();
        router.push('/account/login');
        router.refresh();
      }}
      className="text-xs text-danger hover:underline"
    >
      {isAr ? 'تسجيل الخروج' : 'Sign out'}
    </button>
  );
}
