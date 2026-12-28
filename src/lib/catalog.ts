export const PRODUCT_CATEGORIES = [
  'Subscriptions',
  'Accounts',
  'In-Game Top-Ups',
  'Gift Cards',
  'AI & Productivity',
  'Entertainment',
  'Design & Creative',
  'Music & Audio',
  'Education',
  'Development',
  'Security',
  'Games',
  'Others',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_SORTS = ['featured', 'price_asc', 'price_desc', 'newest', 'name'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export function isProductCategory(value: string | undefined): value is ProductCategory {
  return !!value && (PRODUCT_CATEGORIES as readonly string[]).includes(value);
}

export function isProductSort(value: string | undefined): value is ProductSort {
  return !!value && (PRODUCT_SORTS as readonly string[]).includes(value);
}
