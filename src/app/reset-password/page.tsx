'use client';

import { useEffect } from 'react';

export default function ResetPasswordAliasPage() {
  useEffect(() => {
    const target = `/account/reset-password${window.location.search}${window.location.hash}`;
    window.location.replace(target);
  }, []);

  return null;
}
