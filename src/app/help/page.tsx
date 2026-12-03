import type { Metadata } from 'next';
import HelpClient from '@/components/storefront/HelpClient';
import { HELP_FAQS } from '@/lib/data';
import { fetchServerStoreSettings } from '@/lib/server-catalog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Client Concierge & FAQs | Veloura Luxury',
  description:
    'Shipping timelines, 7-day returns & anti-tarnish warranty, UPI payment guide, and concierge support for Veloura Luxury.',
  alternates: { canonical: '/help' },
};

export default async function HelpPage() {
  const settings = await fetchServerStoreSettings();
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HELP_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <HelpClient initialSettings={settings} />
    </>
  );
}
