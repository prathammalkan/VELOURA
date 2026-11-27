'use client';
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Minus, Plus, Tag, Trash2 } from 'lucide-react';
import Section from '@/components/ui/Section';
import Button from '@/components/ui/Button';
import { useCartStore, useSettingsStore, useToastStore } from '@/lib/store';

export default function Cart() {
  const { items, couponCode, couponDiscount, removeFromCart, updateQuantity, setCoupon } =
    useCartStore();
  const settings = useSettingsStore((s) => s.settings);
  const pushToast = useToastStore((s) => s.push);

  const [promoInput, setPromoInput] = useState(couponCode || '');
  const [applyingPromo, setApplyingPromo] = useState(false);

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discounted = Math.max(0, subtotal - couponDiscount);
  const freeShippingThreshold = settings.free_shipping_threshold || 999;
  const shippingFee = discounted >= freeShippingThreshold || subtotal === 0 ? 0 : settings.shipping_fee || 79;
  const total = discounted + shippingFee;
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - discounted);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setApplyingPromo(true);
    try {
      const res = await fetch('/api/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput.trim(), subtotal }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error || 'Invalid promo code', 'error');
        setCoupon(null, 0);
      } else {
        setCoupon(json.code, json.discount);
        pushToast(json.description || `Promo ${json.code} applied!`);
      }
    } catch {
      pushToast('Failed to verify promo code', 'error');
    } finally {
      setApplyingPromo(false);
    }
  };

  if (items.length === 0) {
    return (
      <Section title="Your Shopping Bag">
        <div className="text-center py-14 bg-white rounded-2xl border border-blush/30 max-w-lg mx-auto p-8">
          <p className="text-secondary mb-6">Your Veloura bag is currently empty.</p>
          <Link href="/shop">
            <Button>Explore Jewellery</Button>
          </Link>
        </div>
      </Section>
    );
  }

  return (
    <Section title="Your Shopping Bag">
      <div className="flex flex-col lg:flex-row gap-10">
        <div className="w-full lg:w-2/3 space-y-4">
          {/* Free shipping progress */}
          <div className="bg-white border border-blush/30 rounded-2xl p-4 text-sm">
            {remainingForFreeShipping === 0 ? (
              <p className="text-emerald-700 font-medium">
                ✦ Congratulations! Your order qualifies for complimentary express shipping.
              </p>
            ) : (
              <p className="text-secondary">
                Add <span className="text-primary font-semibold">₹{remainingForFreeShipping.toLocaleString()}</span> more for complimentary express shipping.
              </p>
            )}
          </div>

          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-5 p-5 bg-white rounded-2xl shadow-sm border border-blush/25"
            >
              <Link
                href={`/product/${item.id}`}
                className="w-20 h-24 sm:w-24 sm:h-24 bg-blush/20 rounded-xl overflow-hidden relative flex-shrink-0"
              >
                {item.image ? (
                  <Image src={item.image} alt={item.name} fill className="object-cover" sizes="96px" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-secondary/40">
                    Veloura
                  </div>
                )}
              </Link>

              <div className="flex-grow min-w-0">
                <Link href={`/product/${item.id}`} className="hover:text-gold transition-colors">
                  <h3 className="font-heading text-lg text-primary truncate">{item.name}</h3>
                </Link>
                <p className="text-secondary text-sm mb-3">₹{item.price.toLocaleString()}</p>
                <div className="flex items-center gap-4">
                  <div className="flex items-center border border-gray-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                      aria-label="Decrease quantity"
                      className="px-3 py-1.5 text-secondary hover:text-primary cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="px-3 py-1.5 text-secondary hover:text-primary cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    className="inline-flex items-center gap-1 text-red-500 text-xs hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>

              <div className="font-semibold text-base sm:text-lg text-primary">
                ₹{(item.price * item.quantity).toLocaleString()}
              </div>
            </div>
          ))}

          <Link href="/shop" className="inline-block pt-2">
            <Button variant="secondary">&larr; Continue Shopping</Button>
          </Link>
        </div>

        {/* Summary */}
        <div className="w-full lg:w-1/3">
          <div className="bg-white p-7 rounded-2xl border border-blush/30 shadow-sm sticky top-24">
            <h3 className="font-heading text-2xl mb-5 text-primary">Order Summary</h3>

            <form onSubmit={handleApplyCoupon} className="flex gap-2 mb-6">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-gold absolute left-3 top-3.5" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (VELOURA10)"
                  className="w-full bg-ivory border border-blush/40 rounded-xl pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-gold"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary" disabled={applyingPromo}>
                {applyingPromo ? '...' : 'Apply'}
              </Button>
            </form>

            <div className="space-y-3 text-sm border-b border-blush/25 pb-4 mb-4">
              <div className="flex justify-between text-secondary">
                <span>Subtotal</span>
                <span className="text-primary">₹{subtotal.toLocaleString()}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({couponCode})</span>
                  <span>-₹{couponDiscount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-secondary">
                <span>Shipping</span>
                <span className="text-primary">
                  {shippingFee === 0 ? 'Complimentary' : `₹${shippingFee}`}
                </span>
              </div>
            </div>

            <div className="flex justify-between mb-6 font-heading text-2xl text-primary">
              <span>Total</span>
              <span className="text-gold">₹{total.toLocaleString()}</span>
            </div>

            <Link href="/checkout">
              <Button className="w-full">Proceed to Checkout</Button>
            </Link>
          </div>
        </div>
      </div>
    </Section>
  );
}
