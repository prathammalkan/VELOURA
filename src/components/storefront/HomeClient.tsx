'use client';
import { useState } from 'react';
import Button from '@/components/ui/Button';
import ProductCard from '@/components/ui/ProductCard';
import Section from '@/components/ui/Section';
import { useProductStore, useToastStore } from '@/lib/store';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { Award, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import type { Category, Product } from '@/lib/types';

interface HomeClientProps {
  initialProducts: Product[];
  initialCategories: Category[];
}

export default function HomeClient({ initialProducts, initialCategories }: HomeClientProps) {
  const storeProducts = useProductStore((s) => s.products);
  const storeCategories = useProductStore((s) => s.categories);
  const storeLoaded = useProductStore((s) => s.loaded);
  const pushToast = useToastStore((s) => s.push);

  const products = storeLoaded ? storeProducts : initialProducts;
  const categories = storeLoaded ? storeCategories : initialCategories;

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [newsletterConsent, setNewsletterConsent] = useState(false);

  const featuredList = products.filter((p) => p.is_featured);
  const featured = (featuredList.length > 0 ? featuredList : products).slice(0, 4);

  const bestSellerList = products.filter((p) => p.is_bestseller);
  const bestSellers = (bestSellerList.length > 0 ? bestSellerList : products).slice(0, 4);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || !newsletterConsent) return;
    setSubscribing(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail, consent: newsletterConsent }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error || 'Could not subscribe', 'error');
      } else {
        pushToast(json.message || 'Subscribed to Veloura Privé!');
        setNewsletterEmail('');
        setNewsletterConsent(false);
      }
    } catch {
      pushToast('Network error while subscribing', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="flex flex-col">
      {/* 1. Split Editorial Hero */}
      <section className="bg-gradient-to-br from-ivory via-blush/20 to-lavender/25 border-b border-blush/30">
        <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-20 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="text-center lg:text-left"
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-gold/30 text-gold text-xs uppercase tracking-[0.2em] font-medium mb-6 shadow-sm">
              <Sparkles className="w-3.5 h-3.5" /> New 2026 Atelier Edit
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-heading mb-6 leading-[1.12] text-primary">
              Luxury That Feels Expensive. Isn&apos;t.
            </h1>
            <p className="text-base md:text-lg text-secondary mb-9 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Demi-fine 18k gold vermeil and freshwater pearl silhouettes engineered to resist tarnish, celebrate everyday grace, and elevate every moment.
            </p>
            <div className="flex flex-wrap justify-center lg:justify-start gap-4">
              <Link href="/shop">
                <Button variant="primary" size="lg">Shop Collection</Button>
              </Link>
              <Link href="/shop?sort=bestseller">
                <Button variant="secondary" size="lg">Explore Best Sellers</Button>
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="relative"
          >
            <div className="relative aspect-[4/5] max-h-[540px] w-full rounded-3xl overflow-hidden shadow-2xl border border-white/80">
              <Image
                src="/brand/editorial-1.png"
                alt="Veloura Luxury jewellery editorial"
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-primary/70 via-primary/20 to-transparent p-6 text-ivory">
                <p className="text-xs uppercase tracking-widest text-gold font-medium">Signature Series</p>
                <p className="font-heading text-xl">Waterproof • Hypoallergenic • 18k Gold Finish</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Trust Strip */}
      <div className="bg-white py-10 border-b border-blush/30">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { icon: Award, label: '100% Authentic Craft', sub: '18k Vermeil & Pearl' },
            { icon: Truck, label: 'Free Express Shipping', sub: 'On orders above ₹999' },
            { icon: Sparkles, label: 'Anti-Tarnish Warranty', sub: 'Water & sweat safe' },
            { icon: ShieldCheck, label: 'Verified UPI Checkout', sub: 'Encrypted order flow' },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3.5 justify-center md:justify-start">
              <div className="w-10 h-10 rounded-full bg-ivory border border-gold/30 flex items-center justify-center text-gold flex-shrink-0">
                <item.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-heading text-sm sm:text-base text-primary">{item.label}</p>
                <p className="text-xs text-secondary">{item.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Categories Showcase */}
      <Section
        title="Shop by Category"
        subtitle="Curated silhouettes designed to layer effortlessly from dawn to midnight."
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8">
          {categories.filter((c) => c.is_active !== false).slice(0, 4).map((cat) => (
            <Link
              key={cat.id}
              href={`/shop?category=${encodeURIComponent(cat.name)}`}
              className="group relative aspect-[3/4] rounded-2xl overflow-hidden shadow-sm border border-blush/20"
            >
              {cat.image_url ? (
                <Image
                  src={cat.image_url}
                  alt={cat.name}
                  fill
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                  sizes="(max-width: 768px) 50vw, 25vw"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-blush/40 to-lavender/40" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-primary/75 via-primary/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
                <h3 className="font-heading text-2xl">{cat.name}</h3>
                <p className="text-xs text-ivory/80 mt-1 group-hover:text-gold transition-colors">
                  Explore Collection →
                </p>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* 4. Featured Collection */}
      <Section
        title="Featured Collection"
        subtitle="Signature pieces hand-picked for luminous everyday styling."
        className="pt-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {featured.map((p) => (
            <ProductCard
              key={p.id}
              id={p.id}
              name={p.name}
              price={p.price}
              compareAtPrice={p.compare_at_price}
              category={p.category}
              image={p.image}
              stock={p.stock}
              isBestseller={p.is_bestseller}
            />
          ))}
        </div>
        <div className="flex justify-center mt-12">
          <Link href="/shop">
            <Button variant="secondary">View All Jewellery</Button>
          </Link>
        </div>
      </Section>

      {/* 5. Editorial Story Banner */}
      <section className="py-20 bg-gradient-to-r from-lavender/35 via-ivory to-blush/35 border-y border-blush/30">
        <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="relative aspect-[4/3] rounded-3xl overflow-hidden shadow-lg border border-white/70">
            <Image
              src="/brand/editorial-2.png"
              alt="The Pastel Atelier Story"
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-gold font-medium mb-3">Our Craft Philosophy</p>
            <h2 className="text-3xl md:text-4xl font-heading text-primary mb-5">
              The Pastel Atelier Collection
            </h2>
            <p className="text-secondary leading-relaxed mb-6">
              Every Veloura piece begins as a hand-sketched study in proportion and softness. We pair 18k gold PVD plating with hypoallergenic cores so your favourite ring, necklace, or bracelet retains its radiance season after season.
            </p>
            <Link href="/shop">
              <Button variant="primary">Discover the Edit</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Best Sellers */}
      <Section title="Best Sellers" subtitle="Most-loved icons cherished by thousands across India.">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {bestSellers.map((p) => (
            <ProductCard
              key={p.id}
              id={p.id}
              name={p.name}
              price={p.price}
              compareAtPrice={p.compare_at_price}
              category={p.category}
              image={p.image}
              stock={p.stock}
              isBestseller={p.is_bestseller}
            />
          ))}
        </div>
      </Section>

      {/* 7. Testimonials */}
      <section className="bg-white py-20 border-t border-blush/30">
        <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-20 text-center">
          <h2 className="text-3xl md:text-4xl font-heading mb-14 text-primary">Crafted for Everyday Grace</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                title: 'Water & Sweat Resistant',
                detail: 'Engineered with 18k gold PVD coating so daily showers and humid Indian summers never dull your shine.',
              },
              {
                title: 'Hypoallergenic Cores',
                detail: '100% nickel-free and lead-free sterling brass and titanium posts designed for sensitive skin.',
              },
              {
                title: 'Heirloom Packaging',
                detail: 'Every piece ships insured in our signature Veloura velvet pouch with a care guide and warranty.',
              },
            ].map((pillar, i) => (
              <motion.div
                key={i}
                whileHover={{ y: -4 }}
                className="bg-ivory p-8 rounded-2xl border border-blush/25 shadow-sm text-left"
              >
                <div className="text-gold text-lg mb-4">✦</div>
                <h3 className="font-heading text-xl font-semibold text-primary mb-3">{pillar.title}</h3>
                <p className="text-secondary text-sm leading-relaxed">{pillar.detail}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Newsletter CTA */}
      <section className="py-24 bg-primary text-ivory text-center px-6">
        <div className="max-w-xl mx-auto">
          <p className="text-xs uppercase tracking-[0.2em] text-gold mb-3">Veloura Privé</p>
          <h2 className="text-3xl md:text-5xl font-heading mb-5">Ready to Shine?</h2>
          <p className="text-ivory/80 mb-8 text-sm md:text-base">
            Join our private list for early access to limited drops and receive 10% off your first order with code <span className="text-gold font-semibold">VELOURA10</span>.
          </p>
          <form onSubmit={handleSubscribe} className="flex flex-col gap-3">
            <input
              type="email"
              required
              aria-label="Email address for Veloura Privé newsletter"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 bg-white/10 border border-ivory/20 rounded-[12px] px-4 py-3 text-ivory placeholder-ivory/50 focus:outline-none focus:border-gold"
            />
            <label className="flex items-center gap-2 text-sm text-ivory/80 text-left"><input type="checkbox" required checked={newsletterConsent} onChange={(e) => setNewsletterConsent(e.target.checked)} /> I agree to receive newsletter emails and can unsubscribe at any time.</label>
            <Button type="submit" variant="primary" disabled={subscribing || !newsletterConsent}>
              {subscribing ? 'Joining...' : 'Subscribe'}
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
