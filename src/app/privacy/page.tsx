import type { Metadata } from 'next';
import Link from 'next/link';
import Section from '@/components/ui/Section';

export const metadata: Metadata = {
  title: 'Privacy Policy (DPDP Act 2023) | Veloura Luxury',
  description:
    'Learn how Veloura Luxury collects, uses, secures, and lets you export or erase your personal data under India’s Digital Personal Data Protection Act, 2023.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPolicyPage() {
  return (
    <Section title="Privacy Policy" subtitle="Compliant with India’s Digital Personal Data Protection (DPDP) Act, 2023">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-blush/30 p-8 sm:p-10 shadow-sm space-y-6 text-sm text-secondary leading-relaxed">
        <p className="text-xs uppercase tracking-wider text-gold font-semibold">
          Effective Date: December 2026 • Data Fiduciary: Veloura Luxury
        </p>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">1. Personal Data We Collect</h2>
          <p>
            When you browse, create an account, subscribe to Veloura Privé, or place an order, we collect only the personal data strictly necessary for fulfillment and client support: your full name, email address, contact phone number, delivery address, order items, and optional UPI payment verification screenshots.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">2. Purpose &amp; Lawful Basis</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Processing and delivering your jewellery orders and sending transactional status updates.</li>
            <li>Verifying UPI payment proofs securely in private, access-controlled storage.</li>
            <li>Providing customer concierge assistance, returns, and anti-tarnish warranty support.</li>
            <li>Sending marketing updates only when you explicitly subscribe (with instant opt-out at <Link href="/unsubscribe" className="text-gold underline">/unsubscribe</Link>).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">3. Storage, Security &amp; Retention</h2>
          <p>
            All data is transmitted over TLS/HTTPS and stored in PostgreSQL with Row-Level Security (RLS). Payment verification screenshots are stored in private buckets accessible only to authorized administrators via short-lived signed URLs and are purged after order settlement or statutory retention periods.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">4. Your Rights Under the DPDP Act 2023</h2>
          <p>
            As a Data Principal, you have the right to access a summary of your personal data, request correction, withdraw consent, or request erasure. Signed-in clients can download their data or erase their account directly from{' '}
            <Link href="/account?tab=settings" className="text-gold underline">My Account → Profile &amp; Privacy</Link>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-xl text-primary">5. Grievance Officer</h2>
          <p>
            For any privacy inquiry, correction, or grievance under the DPDP Act 2023, contact our Grievance Officer at{' '}
            <span className="text-primary font-medium">concierge@velouraluxury.com</span>. We acknowledge requests within 48 hours and resolve them within statutory timelines.
          </p>
        </section>
      </div>
    </Section>
  );
}
