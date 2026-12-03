import type { MetadataRoute } from 'next';
import { fetchServerCatalog } from '@/lib/server-catalog';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://velouraluxury.com';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products } = await fetchServerCatalog();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/shop`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/help`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/track`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/privacy`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/terms`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/returns`, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const productRoutes: MetadataRoute.Sitemap = products
    .filter((p) => p.is_active !== false)
    .map((p) => ({
      url: `${SITE_URL}/product/${p.id}`,
      lastModified: p.updated_at || p.created_at ? new Date(p.updated_at || p.created_at || Date.now()) : undefined,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

  return [...staticRoutes, ...productRoutes];
}
