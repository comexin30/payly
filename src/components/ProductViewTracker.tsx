'use client';
import { useEffect } from 'react';
import { trackEvent } from '@/lib/analyticsClient';
export function ProductViewTracker({ productId, slug }: { productId: string; slug: string }) {
  useEffect(() => { trackEvent('product_view', { product_id: productId, path: `/services/${slug}` }); }, [productId, slug]);
  return null;
}
