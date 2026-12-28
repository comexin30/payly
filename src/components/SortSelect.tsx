'use client';

import { useLocale } from '@/components/LocaleProvider';

export function SortSelect({ defaultValue }: { defaultValue: string }) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  return (
    <select
      id="sort"
      name="sort"
      defaultValue={defaultValue}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="input w-auto min-w-[168px] py-2 text-xs"
    >
      <option value="featured">{isAr ? 'المميزة' : 'Featured'}</option>
      <option value="price_asc">{isAr ? 'السعر: من الأقل للأعلى' : 'Price: low to high'}</option>
      <option value="price_desc">{isAr ? 'السعر: من الأعلى للأقل' : 'Price: high to low'}</option>
      <option value="newest">{isAr ? 'الأحدث' : 'Newest'}</option>
      <option value="name">{isAr ? 'الاسم أ–ي' : 'Name A–Z'}</option>
    </select>
  );
}
