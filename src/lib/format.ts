export function formatEGP(amount: number, locale: 'en' | 'ar' = 'en'): string {
  if (locale === 'ar') {
    return `${new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 }).format(amount)} ج.م`;
  }
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(iso: string, locale: 'en' | 'ar' = 'en'): string {
  if (locale === 'ar') {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  }
  return new Intl.DateTimeFormat('en-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}
