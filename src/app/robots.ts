import { getSiteUrl } from '@/lib/siteUrl';
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/checkout', '/orders', '/account'] }],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
