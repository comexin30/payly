import { createClient } from './supabase/server';
import { Product, ProductVariant } from './types';
import { ProductCategory, ProductSort } from './catalog';

export interface ProductSearchOptions {
  q?: string;
  category?: ProductCategory;
  sort?: ProductSort;
  minPrice?: number;
  maxPrice?: number;
}

function normalizeProduct(row: Record<string, unknown>): Product {
  const rawVariants = Array.isArray(row.variants) ? row.variants : [];
  const variants = (rawVariants as ProductVariant[])
    .filter((variant) => variant.active !== false)
    .map((variant) => ({ ...variant, price_egp: Number(variant.price_egp), display_position: Number(variant.display_position) }))
    .sort((a, b) => a.display_position - b.display_position || a.price_egp - b.price_egp || a.name.localeCompare(b.name));
  const accountFulfillmentType =
    row.account_fulfillment_type === 'new_only' || row.account_fulfillment_type === 'existing_only'
      ? row.account_fulfillment_type
      : 'both';
  return {
    ...(row as unknown as Product),
    price_egp: Number(row.price_egp),
    account_fulfillment_type: accountFulfillmentType,
    variants,
  };
}

const PRODUCT_SELECT = '*, variants:product_variants(*)';

export async function getActiveProducts(options: ProductSearchOptions = {}): Promise<Product[]> {
  const supabase = await createClient();
  let query = supabase.from('products').select(PRODUCT_SELECT).eq('active', true);

  // Search is applied after the RLS-protected query rather than building a
  // raw PostgREST `.or(...)` expression from user input. This avoids query
  // grammar injection edge cases while still searching all customer-facing
  // product text. Catalog filters/sorting remain database-side.
  const searchTerm = options.q?.trim().toLocaleLowerCase() ?? '';
  if (options.category) query = query.eq('category', options.category);
  if (Number.isFinite(options.minPrice)) query = query.gte('price_egp', Number(options.minPrice));
  if (Number.isFinite(options.maxPrice)) query = query.lte('price_egp', Number(options.maxPrice));

  switch (options.sort) {
    case 'price_asc':
      query = query.order('price_egp', { ascending: true }).order('name', { ascending: true });
      break;
    case 'price_desc':
      query = query.order('price_egp', { ascending: false }).order('name', { ascending: true });
      break;
    case 'newest':
      query = query.order('created_at', { ascending: false });
      break;
    case 'name':
      query = query.order('name', { ascending: true });
      break;
    default:
      query = query
        .order('display_position', { ascending: true })
        .order('featured', { ascending: false })
        .order('created_at', { ascending: true });
  }

  const { data, error } = await query;
  if (error) {
    console.error('getActiveProducts', error.message);
    return [];
  }
  const products = (data ?? []).map((row) => normalizeProduct(row as Record<string, unknown>));
  if (!searchTerm) return products;

  return products.filter((product) =>
    [product.name, product.short_description, product.description, product.category]
      .some((value) => value.toLocaleLowerCase().includes(searchTerm))
  );
}

export async function getFeaturedProducts(limit = 6): Promise<Product[]> {
  const products = await getActiveProducts();
  const featured = products.filter((p) => p.featured);
  const remaining = products.filter((p) => !p.featured);
  return [...featured, ...remaining].slice(0, limit);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('slug', slug)
    .eq('active', true)
    .maybeSingle();

  if (error || !data) return null;
  return normalizeProduct(data as Record<string, unknown>);
}
