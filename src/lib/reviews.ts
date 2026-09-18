import { createClient } from './supabase/server';
import { Review } from './types';

type PublicReview = Omit<Review, 'order_id' | 'customer_id' | 'status'> & { status: 'approved'; order_id: ''; customer_id: '' };

function normalizePublicReview(row: Record<string, unknown>): Review {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    order_id: '',
    customer_id: '',
    customer_name: String(row.customer_name ?? 'Verified customer'),
    rating: Number(row.rating),
    title: row.title ? String(row.title) : null,
    comment: String(row.comment ?? ''),
    status: 'approved',
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  } as PublicReview;
}

export async function getApprovedReviews(productId: string, limit = 8): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_reviews')
    .select('*')
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []).map((row) => normalizePublicReview(row as Record<string, unknown>));
}

export async function getReviewSummary(productId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from('public_reviews').select('rating').eq('product_id', productId);
  const ratings = error ? [] : (data ?? []).map((row) => Number(row.rating));
  const count = ratings.length;
  const average = count ? ratings.reduce((a, b) => a + b, 0) / count : 0;
  return { count, average };
}

export async function getRecentApprovedReviews(limit = 3): Promise<(Review & { product_name?: string })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_reviews')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data?.length) return [];

  const ids = [...new Set(data.map((row) => String(row.product_id)))];
  const { data: products } = await supabase.from('products').select('id, name').in('id', ids);
  const names = new Map((products ?? []).map((p) => [p.id, p.name]));
  return data.map((row) => ({
    ...normalizePublicReview(row as Record<string, unknown>),
    product_name: names.get(row.product_id) ?? undefined,
  }));
}
