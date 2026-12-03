import type { Metadata } from 'next';
import Link from 'next/link';
import Section from '@/components/ui/Section';

export const metadata: Metadata = {
  title: 'Terms & Conditions | Veloura Luxury',
  description:
    'Terms of service, INR pricing, UPI order verification, intellectual property, and consumer protections for Veloura Luxury.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <Section title="Terms & Conditions" subtitle="Clear terms governing purchases from Veloura Luxury">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-blush/30 p-8 sm:p-10 shadow-sm space-y-6 text-sm text-secondary leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">1. Eligibility &amp; Storefront Orders</h2>
          <p>
            By placing an order on Veloura Luxury, you confirm that the shipping and contact information provided is accurate and that you are legally capable of entering into a binding contract under Indian law.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">2. Pricing, Stock &amp; Promotional Codes</h2>
          <p>
            All prices are listed in Indian Rupees (INR) inclusive of applicable packaging. Product availability, stock counts, and coupon eligibility are validated atomically server-side at order submission.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">3. UPI Payment Verification &amp; Dispatch</h2>
          <p>
            Orders placed via UPI remain in <em>Pending Verification</em> until our team confirms receipt of funds. Verified orders are dispatched within 24 business hours via insured domestic couriers. Unverified or unpaid orders may be cancelled automatically, restoring reserved inventory.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">4. Returns, Cancellations &amp; Warranty</h2>
          <p>
            Cancellations are accepted within 12 hours prior to dispatch. Eligible returns and exchanges are governed by our{' '}
            <Link href="/returns" className="text-gold underline">Returns &amp; Warranty Policy</Link>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">5. Governing Law</h2>
          <p>
            These terms are governed by the laws of India, subject to the Consumer Protection Act, 2019 and the Information Technology Act, 2000.
          </p>
        </section>
      </div>
    </Section>
  );
}
