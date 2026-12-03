import type { Metadata } from 'next';
import HomeClient from '@/components/storefront/HomeClient';
import { fetchServerCatalog } from '@/lib/server-catalog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Veloura Luxury | Fine Anti-Tarnish 18k Gold Vermeil Jewellery',
  description:
    'Discover demi-fine 18k gold vermeil necklaces, pearl drop earrings, tennis bracelets, and eternity rings crafted to resist tarnish across India.',
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const { products, categories } = await fetchServerCatalog();
  return <HomeClient initialProducts={products} initialCategories={categories} />;
}
