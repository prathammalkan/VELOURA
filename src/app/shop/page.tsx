import { Suspense } from 'react';
import type { Metadata } from 'next';
import Section from '@/components/ui/Section';
import ShopClient from '@/components/storefront/ShopClient';
import { fetchServerCatalog } from '@/lib/server-catalog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Shop All Jewellery | Veloura Luxury',
  description:
    'Browse anti-tarnish 18k gold vermeil necklaces, pearl earrings, bracelets, and rings. Free insured shipping across India above ₹999.',
  alternates: { canonical: '/shop' },
};

export default async function ShopPage() {
  const { products, categories } = await fetchServerCatalog();
  return (
    <Suspense fallback={<Section className="py-16 text-center"><p>Loading collection...</p></Section>}>
      <ShopClient initialProducts={products} initialCategories={categories} />
    </Suspense>
  );
}
