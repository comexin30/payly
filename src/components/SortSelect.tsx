'use client';

export function SortSelect({ defaultValue }: { defaultValue: string }) {
  return (
    <select
      id="sort"
      name="sort"
      defaultValue={defaultValue}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="input w-auto min-w-[170px] py-2.5 text-xs"
    >
      <option value="featured">Featured</option>
      <option value="price_asc">Price: low to high</option>
      <option value="price_desc">Price: high to low</option>
      <option value="newest">Newest</option>
      <option value="name">Name A–Z</option>
    </select>
  );
}
