'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, MessageCircle, RotateCcw, Truck } from 'lucide-react';
import Section from '@/components/ui/Section';
import { useSettingsStore } from '@/lib/store';

const faqs = [
  {
    q: 'How long does shipping take?',
    a: 'Standard insured shipping takes 4–6 business days across India. Orders are dispatched within 24 hours of payment verification.',
  },
  {
    q: 'What is your return & exchange policy?',
    a: 'We offer a 7-day easy return or exchange policy. Pieces must remain unworn in their original velvet pouch with tags intact.',
  },
  {
    q: 'How do I track my order?',
    a: 'Use our Track Order page anytime with your Order Number and checkout phone/email, or check your Order History inside My Account.',
  },
  {
    q: 'Is Veloura jewellery anti-tarnish & skin-safe?',
    a: 'Yes. Every piece uses 18k gold PVD vermeil over hypoallergenic, nickel-free cores designed to resist tarnish from everyday wear.',
  },
  {
    q: 'How do I pay for my order?',
    a: 'At checkout, scan our official UPI QR or use our UPI ID via GPay, PhonePe, or Paytm, then upload your payment screenshot.',
  },
  {
    q: 'Can I modify or cancel my order?',
    a: 'Orders can be modified or cancelled within 12 hours of placement before dispatch. Message our WhatsApp concierge with your Order ID.',
  },
];

export default function Help() {
  const [open, setOpen] = useState<number | null>(0);
  const settings = useSettingsStore((s) => s.settings);

  return (
    <Section className="py-14">
      <div className="text-center mb-14">
        <h1 className="font-heading text-4xl md:text-5xl mb-4 text-primary">Client Concierge</h1>
        <p className="text-secondary max-w-xl mx-auto">
          Answers to common questions about care, shipping, returns, and order verification.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-7 mb-16">
        <motion.div whileHover={{ y: -4 }} className="bg-white border border-blush/30 rounded-2xl p-7 text-center shadow-sm">
          <Truck className="w-8 h-8 text-gold mx-auto mb-3" />
          <h3 className="font-heading text-xl mb-2 text-primary">Express Shipping</h3>
          <p className="text-secondary text-sm">
            Complimentary shipping above ₹{settings.free_shipping_threshold}. Delivered in 4–6 days.
          </p>
        </motion.div>
        <motion.div whileHover={{ y: -4 }} className="bg-white border border-blush/30 rounded-2xl p-7 text-center shadow-sm">
          <RotateCcw className="w-8 h-8 text-gold mx-auto mb-3" />
          <h3 className="font-heading text-xl mb-2 text-primary">7-Day Returns</h3>
          <p className="text-secondary text-sm">Hassle-free exchanges and quality-backed warranty.</p>
        </motion.div>
        <motion.div whileHover={{ y: -4 }} className="bg-white border border-blush/30 rounded-2xl p-7 text-center shadow-sm">
          <MessageCircle className="w-8 h-8 text-gold mx-auto mb-3" />
          <h3 className="font-heading text-xl mb-2 text-primary">WhatsApp Concierge</h3>
          <p className="text-secondary text-sm">
            Reach us directly at {settings.support_phone} for instant order support.
          </p>
        </motion.div>
      </div>

      <div className="max-w-3xl mx-auto">
        <h2 className="font-heading text-3xl mb-8 text-primary text-center">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <div key={i} className="bg-white border border-blush/25 rounded-2xl overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full text-left px-6 sm:px-8 py-5 flex justify-between items-center font-medium text-primary hover:text-gold transition-colors cursor-pointer"
              >
                <span>{faq.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-gold transition-transform duration-200 flex-shrink-0 ${
                    open === i ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <AnimatePresence>
                {open === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <p className="px-6 sm:px-8 pb-6 text-secondary text-sm leading-relaxed">{faq.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-16 text-center bg-primary rounded-3xl p-10 sm:p-12 text-ivory">
        <h3 className="font-heading text-3xl mb-3">Still Need Assistance?</h3>
        <p className="text-ivory/80 mb-8 text-sm">
          Our concierge team is available Mon–Sat, 9am–7pm IST ({settings.support_email}).
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <a
            href={`https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(
              'Hello Veloura Luxury team, I need assistance with my order.'
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-7 py-3.5 rounded-[14px] transition-colors text-sm"
          >
            Chat on WhatsApp
          </a>
          <Link
            href="/track"
            className="inline-block border border-gold text-gold hover:bg-gold hover:text-white font-medium px-7 py-3.5 rounded-[14px] transition-colors text-sm"
          >
            Track an Order
          </Link>
        </div>
      </div>
    </Section>
  );
}
