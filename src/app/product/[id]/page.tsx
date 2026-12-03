import type { Metadata } from 'next';
import ProductClient from '@/components/storefront/ProductClient';
import { fetchServerProductById } from '@/lib/server-catalog';

export const revalidate = 60;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://velouraluxury.com';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { product } = await fetchServerProductById(id);

  if (!product) {
    return {
      title: 'Piece Not Found | Veloura Luxury',
      description: 'This jewellery piece is currently unavailable.',
    };
  }

  return {
    title: `${product.name} | Veloura Luxury`,
    description:
      product.description ||
      `${product.name} in ${product.category} — anti-tarnish 18k gold finish by Veloura Luxury.`,
    alternates: { canonical: `/product/${product.id}` },
    openGraph: {
      title: `${product.name} | Veloura Luxury`,
      description: product.description,
      images: product.image ? [{ url: product.image, alt: product.name }] : undefined,
      type: 'website',
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { product, reviews } = await fetchServerProductById(id);

  const avgRating =
    reviews.length > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1))
      : null;

  const productJsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        sku: product.sku || product.id,
        category: product.category,
        image: [product.image, ...(product.images || [])].filter(Boolean),
        brand: {
          '@type': 'Brand',
          name: 'Veloura Luxury',
        },
        offers: {
          '@type': 'Offer',
          url: `${SITE_URL}/product/${product.id}`,
          priceCurrency: 'INR',
          price: product.price,
          availability:
            product.stock > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
        },
        ...(avgRating
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: avgRating,
                reviewCount: reviews.length,
              },
            }
          : {}),
      }
    : null;

  const breadcrumbJsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
          {
            '@type': 'ListItem',
            position: 2,
            name: product.category,
            item: `${SITE_URL}/shop?category=${encodeURIComponent(product.category)}`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: product.name,
            item: `${SITE_URL}/product/${product.id}`,
          },
        ],
      }
    : null;

  return (
    <>
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      {breadcrumbJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <ProductClient productId={id} initialProduct={product} initialReviews={reviews} />
    </>
  );
}
