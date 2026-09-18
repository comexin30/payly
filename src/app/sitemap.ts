import { getSiteUrl } from '@/lib/siteUrl';
import type { MetadataRoute } from 'next';
import { getActiveProducts } from '@/lib/products';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const products = await getActiveProducts();

  const generatedAt = new Date();
  return [
    { url: siteUrl, lastModified: generatedAt, changeFrequency: 'weekly', priority: 1 },
    { url: `${siteUrl}/services`, lastModified: generatedAt, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${siteUrl}/support`, lastModified: generatedAt, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${siteUrl}/legal/terms`, lastModified: generatedAt, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${siteUrl}/legal/refund-policy`, lastModified: generatedAt, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${siteUrl}/legal/privacy`, lastModified: generatedAt, changeFrequency: 'monthly', priority: 0.2 },
    ...products.map((product) => ({
      url: `${siteUrl}/services/${product.slug}`,
      lastModified: new Date(product.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
  ];
}
