import type { Metadata } from 'next';
import Link from 'next/link';
import Section from '@/components/ui/Section';

export const metadata: Metadata = {
  title: 'Returns, Exchanges & Anti-Tarnish Warranty | Veloura Luxury',
  description:
    'Veloura Luxury 7-day return and exchange policy, damaged-in-transit replacement guarantee, and 18k gold vermeil anti-tarnish care guide.',
  alternates: { canonical: '/returns' },
};

export default function ReturnsPage() {
  return (
    <Section
      title="Returns & Anti-Tarnish Warranty"
      subtitle="Transparent 7-day exchanges, damage protection, and jewellery care standards"
    >
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-blush/30 p-8 sm:p-10 shadow-sm space-y-6 text-sm text-secondary leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">1. 7-Day Easy Return &amp; Exchange Window</h2>
          <p>
            You may request an exchange or store-credit/refund return within 7 calendar days of delivery. Returned pieces must be unworn, unaltered, and enclosed in the original Veloura velvet pouch with tags intact. For hygiene reasons, pierced earrings are eligible for return only if sealed or damaged upon arrival.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">2. Transit Damage &amp; Wrong Item Guarantee</h2>
          <p>
            If your order arrives damaged or incorrect, share a quick unboxing photo or video with our concierge within 48 hours of delivery along with your Order Number. We arrange a complimentary replacement or full refund.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">3. Anti-Tarnish Warranty &amp; Care</h2>
          <p>
            Every Veloura piece features 18k gold PVD plating crafted to resist water and daily sweat. To preserve brilliance over years, avoid direct spray of perfumes, hairsprays, or harsh household chemicals, and wipe gently with the included soft cloth before storing in your velvet pouch.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">4. How to Initiate a Return</h2>
          <p>
            Visit{' '}
            <Link href="/track" className="text-gold underline">Track Order</Link> to confirm your order reference, then contact our support team via{' '}
            <Link href="/help" className="text-gold underline">Client Concierge</Link> or email{' '}
            <span className="text-primary font-medium">concierge@velouraluxury.com</span>. Approved refunds are processed within 5–7 business days.
          </p>
        </section>
      </div>
    </Section>
  );
}
