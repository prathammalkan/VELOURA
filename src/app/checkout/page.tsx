'use client';
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { CheckCircle2, Copy, QrCode, ShieldCheck, Upload } from 'lucide-react';
import Section from '@/components/ui/Section';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import {
  useAuthStore,
  useCartStore,
  useOrderStore,
  useProductStore,
  useSettingsStore,
  useToastStore,
} from '@/lib/store';
import { uploadImage } from '@/lib/supabase/storage';
import type { ShippingDetails } from '@/lib/types';

export default function Checkout() {
  const { items, couponCode, couponDiscount, setCoupon, clearCart } = useCartStore();
  const user = useAuthStore((s) => s.user);
  const createOrder = useOrderStore((s) => s.createOrder);
  const fetchProducts = useProductStore((s) => s.fetchProducts);
  const settings = useSettingsStore((s) => s.settings);
  const pushToast = useToastStore((s) => s.push);

  const [step, setStep] = useState(1);
  const [detailsDraft, setDetailsDraft] = useState<Partial<ShippingDetails>>({});
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifyingStock, setVerifyingStock] = useState(false);

  const details: ShippingDetails = {
    name: detailsDraft.name ?? user?.name ?? '',
    phone: detailsDraft.phone ?? user?.phone ?? user?.address?.phone ?? '',
    address: detailsDraft.address ?? user?.address?.address ?? '',
    city: detailsDraft.city ?? user?.address?.city ?? '',
    pincode: detailsDraft.pincode ?? user?.address?.pincode ?? '',
    email: detailsDraft.email ?? user?.email ?? '',
  };

  const setDetails = (next: ShippingDetails) => setDetailsDraft(next);

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discounted = Math.max(0, subtotal - couponDiscount);
  const shippingFee =
    discounted >= (settings.free_shipping_threshold || 999) || subtotal === 0
      ? 0
      : settings.shipping_fee || 79;
  const total = discounted + shippingFee;

  const validateStep1 = () => {
    if (!details.name.trim() || details.name.trim().length < 2) {
      return 'Please enter your full name.';
    }
    if (!/^[+\d\s()-]{7,20}$/.test(details.phone.trim())) {
      return 'Please enter a valid contact phone number.';
    }
    if (!details.address.trim() || details.address.trim().length < 5) {
      return 'Please enter your complete delivery address.';
    }
    if (!details.city.trim() || !/^[A-Za-z0-9\s-]{4,12}$/.test(details.pincode.trim())) {
      return 'Please enter a valid city and pincode.';
    }
    if (!dpdpConsent) {
      return 'Please confirm acceptance of the Privacy Policy and Terms & Conditions to proceed.';
    }
    return '';
  };

  const handleContinueToPayment = async () => {
    const err = validateStep1();
    if (err) {
      setError(err);
      return;
    }

    setError('');
    setVerifyingStock(true);
    try {
      // Pre-flight stock & coupon validation BEFORE displaying UPI payment instructions
      const prodRes = await fetch('/api/products');
      if (prodRes.ok) {
        const liveProducts = await prodRes.json();
        if (Array.isArray(liveProducts) && liveProducts.length > 0) {
          const byId = new Map(
            liveProducts.map((p: { id: string; name: string; stock?: number; is_active?: boolean }) => [p.id, p])
          );
          for (const item of items) {
            const p = byId.get(item.id) as { name: string; stock?: number; is_active?: boolean } | undefined;
            if (!p || p.is_active === false) {
              setError(`"${item.name}" is currently unavailable. Please update your bag.`);
              return;
            }
            if (typeof p.stock === 'number' && p.stock < item.quantity) {
              setError(`Only ${p.stock} unit(s) left for "${p.name}". Please adjust your bag quantity.`);
              return;
            }
          }
        }
      }

      if (couponCode) {
        const couponRes = await fetch('/api/coupons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: couponCode, subtotal }),
        });
        const couponJson = await couponRes.json().catch(() => ({}));
        if (!couponRes.ok || !couponJson.valid) {
          setCoupon(null, 0, null);
          setError(couponJson.error || `Promo code ${couponCode} is no longer valid. Totals updated.`);
          return;
        }
        setCoupon(couponJson.code, couponJson.discount, {
          discount_type: couponJson.discount_type || 'percent',
          discount_value: Number(couponJson.discount_value || 10),
          min_order_amount: Number(couponJson.min_order_amount || 0),
          max_discount: couponJson.max_discount ?? null,
        });
      }

      setStep(2);
    } catch {
      // Allow proceeding if offline, server will still enforce on POST /api/orders
      setStep(2);
    } finally {
      setVerifyingStock(false);
    }
  };

  const handleCreateOrder = async () => {
    if (!file) {
      const proceedWithoutProof = window.confirm(
        'No UPI payment screenshot is attached. Your order will be marked Unpaid until you share proof via WhatsApp. Place order anyway?'
      );
      if (!proceedWithoutProof) return;
    }

    setError('');
    setLoading(true);
    try {
      let paymentProofPath: string | null = null;

      if (file) {
        const uploaded = await uploadImage(file, 'payment-proof');
        if (uploaded.error) {
          throw new Error(`Payment screenshot error: ${uploaded.error}`);
        }
        paymentProofPath = uploaded.url || null;
      }

      const { data: orderData, error: orderError } = await createOrder({
        items,
        shipping: details,
        coupon_code: couponCode,
        payment_proof_url: paymentProofPath,
        customer_email: details.email?.trim() || user?.email || null,
        dpdp_consent: dpdpConsent,
      });

      if (orderError || !orderData) {
        throw new Error(orderError || 'Failed to place order');
      }

      setOrderId(orderData.id);
      setOrderNumber(orderData.order_number || orderData.id.slice(0, 8).toUpperCase());
      setConfirmedTotal(orderData.total ?? total);
      clearCart();
      void fetchProducts();
      setStep(3);
      pushToast('Order placed! Pending payment verification.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const copyUpi = () => {
    navigator.clipboard?.writeText(settings.upi_id);
    pushToast(`Copied UPI ID: ${settings.upi_id}`, 'info');
  };

  if (items.length === 0 && step !== 3) {
    return (
      <Section className="py-16 text-center">
        <p className="text-secondary mb-6">Your shopping bag is empty.</p>
        <Link href="/shop"><Button>Continue Shopping</Button></Link>
      </Section>
    );
  }

  return (
    <Section className="py-10">
      {/* Progress Steps */}
      <div className="max-w-2xl mx-auto mb-10 flex items-center justify-center gap-4 text-xs sm:text-sm">
        {[
          { num: 1, label: 'Shipping' },
          { num: 2, label: 'UPI Payment' },
          { num: 3, label: 'Confirmation' },
        ].map((s, idx) => (
          <div key={s.num} className="flex items-center gap-3">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center font-semibold ${
                step >= s.num ? 'bg-gold text-white' : 'bg-blush/30 text-secondary'
              }`}
            >
              {s.num}
            </span>
            <span className={step >= s.num ? 'text-primary font-medium' : 'text-secondary'}>
              {s.label}
            </span>
            {idx < 2 && <span className="w-8 sm:w-16 h-px bg-blush/50" />}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="flex flex-col lg:flex-row gap-12">
          <div className="w-full lg:w-1/2 bg-white p-8 rounded-2xl border border-blush/30 shadow-sm">
            <h2 className="font-heading text-3xl mb-6 text-primary">Shipping Details</h2>
            {error && (
              <p className="text-red-600 text-sm mb-4 bg-red-50 border border-red-100 p-3 rounded-xl">
                {error}
              </p>
            )}
            <div className="space-y-4">
              <Input
                label="Full Name"
                placeholder="Ananya Sharma"
                value={details.name}
                onChange={(e) => setDetails({ ...details, name: e.target.value })}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Phone Number"
                  placeholder="+91 9876543210"
                  value={details.phone}
                  onChange={(e) => setDetails({ ...details, phone: e.target.value })}
                />
                <Input
                  label="Email (for confirmation)"
                  type="email"
                  placeholder="you@example.com"
                  value={details.email || ''}
                  onChange={(e) => setDetails({ ...details, email: e.target.value })}
                />
              </div>
              <Input
                label="Street Address & Apartment"
                placeholder="Flat 402, Blossom Heights, Bandra West"
                value={details.address}
                onChange={(e) => setDetails({ ...details, address: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="City"
                  placeholder="Mumbai"
                  value={details.city}
                  onChange={(e) => setDetails({ ...details, city: e.target.value })}
                />
                <Input
                  label="Pincode"
                  placeholder="400050"
                  value={details.pincode}
                  onChange={(e) => setDetails({ ...details, pincode: e.target.value })}
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-secondary pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dpdpConsent}
                  onChange={(e) => setDpdpConsent(e.target.checked)}
                  className="mt-0.5 accent-gold w-4 h-4 rounded flex-shrink-0"
                />
                <span>
                  I consent to Veloura Luxury processing my contact and delivery details for order fulfillment in accordance with the{' '}
                  <Link href="/privacy" className="text-gold underline" target="_blank">Privacy Policy</Link> and{' '}
                  <Link href="/terms" className="text-gold underline" target="_blank">Terms &amp; Conditions</Link>.
                </span>
              </label>

              <Button
                className="w-full h-13 mt-2"
                onClick={handleContinueToPayment}
                disabled={verifyingStock}
              >
                {verifyingStock ? 'Verifying Live Stock...' : 'Continue to Payment'}
              </Button>
            </div>
          </div>

          <div className="w-full lg:w-1/2">
            <div className="bg-white p-8 rounded-2xl border border-blush/30 shadow-sm sticky top-24">
              <h3 className="font-heading text-2xl mb-6 text-primary">Order Summary</h3>
              <div className="space-y-4">
                {items.map((item) => (
                  <div key={item.id} className="flex justify-between items-center py-2 border-b border-blush/20">
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 bg-blush/20 rounded-lg relative overflow-hidden flex-shrink-0">
                        {item.image && (
                          <Image src={item.image} alt={item.name} fill className="object-cover" sizes="48px" />
                        )}
                      </div>
                      <div>
                        <p className="text-primary font-medium text-sm">{item.name}</p>
                        <p className="text-secondary text-xs">Qty: {item.quantity}</p>
                      </div>
                    </div>
                    <p className="font-medium text-primary text-sm">
                      ₹{(item.price * item.quantity).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-2 mt-5 text-sm text-secondary">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toLocaleString()}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Promo ({couponCode})</span>
                    <span>-₹{couponDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span>{shippingFee === 0 ? 'Complimentary' : `₹${shippingFee}`}</span>
                </div>
              </div>
              <div className="flex justify-between mt-5 pt-4 border-t border-blush/30 font-heading text-2xl">
                <span>Total</span>
                <span className="text-gold">₹{total.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col lg:flex-row gap-12">
          <div className="w-full lg:w-1/2 bg-white p-8 rounded-2xl border border-blush/30 shadow-sm">
            <h2 className="font-heading text-3xl mb-2 text-primary">Scan &amp; Pay via UPI</h2>
            <p className="text-secondary mb-6">
              Amount Payable: <span className="text-gold font-heading text-2xl font-semibold">₹{total.toLocaleString()}</span>
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-6 p-5 bg-ivory rounded-2xl border border-blush/30 mb-6">
              <div className="w-40 h-40 rounded-xl overflow-hidden bg-white border border-blush/30 relative flex items-center justify-center flex-shrink-0">
                {settings.gpay_qr_url ? (
                  <Image
                    src={settings.gpay_qr_url}
                    alt="Veloura UPI QR Code"
                    fill
                    className="object-contain p-2"
                    unoptimized
                  />
                ) : (
                  <div className="text-center p-3">
                    <QrCode className="w-20 h-20 text-primary mx-auto mb-1" />
                    <span className="text-[10px] uppercase tracking-widest text-secondary">
                      Pay via UPI ID
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-3 text-center sm:text-left">
                <p className="text-xs uppercase tracking-wider text-secondary">Official UPI ID</p>
                <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-gray-200">
                  <span className="font-medium text-primary text-sm select-all">{settings.upi_id}</span>
                  <button
                    type="button"
                    onClick={copyUpi}
                    aria-label="Copy UPI ID"
                    className="text-gold hover:text-primary cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <a
                  href={`upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=${encodeURIComponent(settings.store_name)}&am=${total}&cu=INR`}
                  className="inline-block text-xs text-gold font-medium hover:underline"
                >
                  Open in GPay / PhonePe / Paytm →
                </a>
              </div>
            </div>

            <div className="border-2 border-dashed border-blush/50 rounded-2xl p-6 mb-6 bg-ivory/40">
              <label htmlFor="payment-proof-upload" className="flex items-center gap-2 text-primary font-medium mb-3 text-sm">
                <Upload className="w-4 h-4 text-gold" /> Upload Payment Screenshot (JPEG, PNG, WebP • Max 5MB)
              </label>
              <input
                id="payment-proof-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-gold/15 file:text-primary hover:file:bg-gold/25"
              />
              {file && <p className="text-emerald-700 text-xs mt-2">✓ Attached: {file.name}</p>}
            </div>

            {error && (
              <p className="text-red-600 text-sm mb-4 bg-red-50 border border-red-100 p-3 rounded-xl">
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setStep(1)} disabled={loading}>
                Back
              </Button>
              <Button className="flex-1" onClick={handleCreateOrder} disabled={loading}>
                {loading ? 'Securing Order...' : 'Confirm & Place Order'}
              </Button>
            </div>
            <p className="text-xs text-secondary mt-4 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-gold" /> Prices &amp; stock are verified server-side on order placement.
            </p>
          </div>

          <div className="w-full lg:w-1/2">
            <div className="bg-white p-8 rounded-2xl border border-blush/30 shadow-sm sticky top-24">
              <h3 className="font-heading text-xl mb-4">Delivering To</h3>
              <p className="text-primary font-medium">{details.name}</p>
              <p className="text-secondary text-sm">{details.phone}</p>
              {details.email && <p className="text-secondary text-sm">{details.email}</p>}
              <p className="text-secondary text-sm mb-6">
                {details.address}, {details.city} – {details.pincode}
              </p>
              <div className="flex justify-between font-heading text-2xl border-t border-blush/30 pt-4">
                <span>Total</span>
                <span className="text-gold">₹{total.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-xl mx-auto text-center bg-white p-10 sm:p-12 rounded-3xl border border-blush/30 shadow-sm"
        >
          <div className="w-20 h-20 bg-gold/15 text-gold rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h3 className="font-heading text-3xl mb-3 text-primary">Thank You for Your Order</h3>
          <p className="text-secondary mb-6 text-sm">
            Our concierge team will verify your payment shortly and send shipping updates.
          </p>
          <div className="bg-ivory p-4 rounded-2xl border border-blush/30 mb-8">
            <p className="text-xs uppercase tracking-wider text-secondary mb-1">Order Reference</p>
            <p className="font-heading text-2xl text-gold select-all">{orderNumber || orderId}</p>
            <p className="text-xs text-secondary mt-1">Total: ₹{confirmedTotal.toLocaleString()}</p>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href={`https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(
                `Hello Veloura Luxury, I placed order ${orderNumber || orderId} for ₹${confirmedTotal}. Please verify my payment.`
              )}`}
              target="_blank"
              rel="noreferrer"
            >
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 border-none text-white">
                Share Confirmation on WhatsApp
              </Button>
            </a>
            <div className="grid grid-cols-2 gap-3">
              <Link href="/track">
                <Button variant="secondary" className="w-full">Track Order</Button>
              </Link>
              <Link href="/account">
                <Button variant="secondary" className="w-full">My Account</Button>
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </Section>
  );
}
