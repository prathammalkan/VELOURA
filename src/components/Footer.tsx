'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useSettingsStore } from '@/lib/store';

export default function Footer() {
  const settings = useSettingsStore((s) => s.settings);

  return (
    <footer className="bg-primary text-ivory px-6 sm:px-8 py-16 mt-0 border-t border-gold/20">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-12">
        {/* Brand */}
        <div>
          <div className="relative w-36 h-11 mb-4">
            <Image
              src="/brand/logo-dark.png"
              alt={settings.store_name}
              fill
              className="object-contain object-left"
              sizes="150px"
            />
          </div>
          <p className="text-ivory/65 text-sm leading-relaxed mb-6">
            Timeless anti-tarnish jewelry crafted for every modern silhouette. Luxury that feels effortless.
          </p>
          <div className="flex gap-3">
            <a
              href={`https://wa.me/${settings.whatsapp_number}`}
              target="_blank"
              rel="noreferrer"
              aria-label="WhatsApp Concierge"
              className="px-3.5 py-1.5 bg-ivory/10 rounded-full hover:bg-gold transition-colors text-xs font-medium"
            >
              WhatsApp
            </a>
            <Link
              href="/help"
              className="px-3.5 py-1.5 bg-ivory/10 rounded-full hover:bg-gold transition-colors text-xs font-medium"
            >
              Concierge
            </Link>
          </div>
        </div>

        {/* Shop */}
        <div>
          <h4 className="font-heading text-lg mb-5 text-ivory">Collections</h4>
          <ul className="flex flex-col gap-3 text-ivory/65 text-sm">
            <li><Link href="/shop" className="hover:text-gold transition-colors">All Jewellery</Link></li>
            <li><Link href="/shop?category=Necklaces" className="hover:text-gold transition-colors">Necklaces</Link></li>
            <li><Link href="/shop?category=Earrings" className="hover:text-gold transition-colors">Earrings</Link></li>
            <li><Link href="/shop?category=Bracelets" className="hover:text-gold transition-colors">Bracelets</Link></li>
            <li><Link href="/shop?category=Rings" className="hover:text-gold transition-colors">Rings</Link></li>
          </ul>
        </div>

        {/* Client Care & Legal */}
        <div>
          <h4 className="font-heading text-lg mb-5 text-ivory">Client Care &amp; Policies</h4>
          <ul className="flex flex-col gap-3 text-ivory/65 text-sm">
            <li><Link href="/track" className="hover:text-gold transition-colors">Track Your Order</Link></li>
            <li><Link href="/returns" className="hover:text-gold transition-colors">Returns &amp; Warranty</Link></li>
            <li><Link href="/help" className="hover:text-gold transition-colors">Shipping &amp; FAQs</Link></li>
            <li><Link href="/privacy" className="hover:text-gold transition-colors">Privacy Policy (DPDP)</Link></li>
            <li><Link href="/terms" className="hover:text-gold transition-colors">Terms &amp; Conditions</Link></li>
            <li><Link href="/account" className="hover:text-gold transition-colors">My Account</Link></li>
          </ul>
        </div>

        {/* Contact */}
        <div>
          <h4 className="font-heading text-lg mb-5 text-ivory">Atelier Support</h4>
          <ul className="flex flex-col gap-3 text-ivory/65 text-sm">
            <li>{settings.support_email}</li>
            <li>{settings.support_phone}</li>
            <li className="text-ivory/50">Mon – Sat, 9:00 AM – 7:00 PM IST</li>
            <li>
              <Link href="/unsubscribe" className="text-ivory/50 hover:text-gold transition-colors text-xs">
                Unsubscribe from Newsletter
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-14 pt-8 border-t border-ivory/10 flex flex-col md:flex-row justify-between items-center gap-4 text-ivory/45 text-xs">
        <p>&copy; {new Date().getFullYear()} {settings.store_name}. All rights reserved.</p>
        <p>Handcrafted anti-tarnish jewelry • Encrypted checkout &amp; verified fulfillment.</p>
      </div>
    </footer>
  );
}
