-- Payly — add Games as a supported subscription category.
-- Safe additive migration: no product/order data is deleted or rewritten.

alter table public.products
  drop constraint if exists products_category_check;

alter table public.products
  add constraint products_category_check check (
    category in (
      'AI & Productivity',
      'Entertainment',
      'Design & Creative',
      'Music & Audio',
      'Education',
      'Development',
      'Security',
      'Games',
      'Others'
    )
  );
