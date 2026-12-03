'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, Truck } from 'lucide-react';
import Section from '@/components/ui/Section';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { useAuthStore, useCartStore, useProductStore, useToastStore, useWishlistStore } from '@/lib/store';
import type { Product, Review } from '@/lib/types';

interface ProductClientProps {
  productId: string;
  initialProduct: Product | null;
  initialReviews: Review[];
}

export default function ProductClient({
  productId,
  initialProduct,
  initialReviews,
}: ProductClientProps) {
  const storeProducts = useProductStore((state) => state.products);
  const storeLoaded = useProductStore((state) => state.loaded);
  const product = useMemo(() => {
    if (storeLoaded) {
      return storeProducts.find((p) => p.id === productId) || initialProduct;
    }
    return initialProduct;
  }, [storeLoaded, storeProducts, productId, initialProduct]);

  const user = useAuthStore((s) => s.user);
  const getAccessToken = useAuthStore((s) => s.getAccessToken);
  const addToCart = useCartStore((state) => state.addToCart);
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist);
  const isWishlisted = useWishlistStore((state) => state.items.includes(productId));
  const pushToast = useToastStore((s) => s.push);

  const [activeTab, setActiveTab] = useState<'description' | 'additional' | 'reviews'>('description');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [reviewForm, setReviewForm] = useState({ author_name: '', rating: 5, title: '', comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!productId) return;
    fetch(`/api/reviews?product_id=${encodeURIComponent(productId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setReviews(data);
      })
      .catch(() => {});
  }, [productId]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list = [product.image, ...(product.images || [])].filter(Boolean);
    return Array.from(new Set(list));
  }, [product]);

  if (!product) {
    return (
      <Section className="py-20 text-center">
        <h1 className="font-heading text-3xl text-primary mb-3">Piece Not Found</h1>
        <p className="text-secondary mb-8">This item may have moved or is currently unavailable.</p>
        <Link href="/shop"><Button>Return to Shop</Button></Link>
      </Section>
    );
  }

  const isOutOfStock = product.stock <= 0;
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(
      {
        id: product.id,
        name: product.name,
        price: product.price,
        quantity,
        image: product.image,
      },
      product.stock
    );
    pushToast(`Added ${quantity} × ${product.name} to bag`);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const token = await getAccessToken();
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          product_id: product.id,
          author_name: reviewForm.author_name || user?.name || 'Veloura Client',
          rating: reviewForm.rating,
          title: reviewForm.title,
          comment: reviewForm.comment,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error || 'Could not submit review', 'error');
      } else {
        setReviewForm({ author_name: '', rating: 5, title: '', comment: '' });
        if (json.pendingModeration || json.is_approved === false) {
          pushToast('Thank you! Your review has been submitted for moderation.', 'info');
        } else {
          setReviews((prev) => [json, ...prev]);
          pushToast('Thank you for sharing your review!');
        }
      }
    } catch {
      pushToast('Failed to submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <Section className="py-10">
      <div className="text-xs text-secondary mb-6 flex items-center gap-2">
        <Link href="/" className="hover:text-gold">Home</Link>
        <span>/</span>
        <Link href={`/shop?category=${encodeURIComponent(product.category)}`} className="hover:text-gold">
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-primary">{product.name}</span>
      </div>

      <div className="flex flex-col lg:flex-row gap-12 lg:gap-16 mb-20">
        {/* Left: Gallery */}
        <div className="w-full lg:w-1/2 flex flex-col-reverse sm:flex-row gap-4">
          {gallery.length > 1 && (
            <div className="flex sm:flex-col gap-3 sm:w-20 flex-shrink-0 overflow-x-auto">
              {gallery.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  className={`w-20 h-24 rounded-xl bg-blush/20 overflow-hidden border-2 transition-colors relative flex-shrink-0 cursor-pointer ${
                    activeImageIndex === idx ? 'border-gold' : 'border-transparent'
                  }`}
                >
                  <Image src={img} alt={`${product.name} view ${idx + 1}`} fill className="object-cover" sizes="80px" />
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 aspect-[4/5] bg-blush/15 rounded-2xl overflow-hidden relative border border-blush/25">
            {gallery[activeImageIndex] ? (
              <Image
                src={gallery[activeImageIndex]}
                alt={product.name}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
              />
            ) : (
              <div className="absolute inset-0 bg-blush/20" />
            )}
          </div>
        </div>

        {/* Right: Details */}
        <div className="w-full lg:w-1/2 flex flex-col pt-2">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-xs uppercase tracking-widest text-gold font-semibold">
              {product.category}
            </span>
            {product.sku && <span className="text-xs text-secondary/60">SKU: {product.sku}</span>}
          </div>

          <h1 className="text-3xl md:text-5xl font-heading mb-4 text-primary">{product.name}</h1>

          <div className="flex items-baseline gap-3 mb-5">
            <p className="text-3xl text-gold font-semibold">₹{product.price.toLocaleString()}</p>
            {product.compare_at_price && product.compare_at_price > product.price && (
              <p className="text-lg text-secondary/60 line-through">
                ₹{product.compare_at_price.toLocaleString()}
              </p>
            )}
          </div>

          <div className="flex items-center gap-4 mb-6 border-b border-blush/30 pb-6">
            {avgRating ? (
              <>
                <span className="text-gold tracking-wider">
                  {'★'.repeat(Math.round(Number(avgRating)))}
                </span>
                <span className="text-sm text-secondary">
                  {avgRating} ({reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'})
                </span>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('reviews')}
                className="text-sm text-secondary hover:text-gold transition-colors cursor-pointer"
              >
                No verified reviews yet — share your thoughts
              </button>
            )}
            <span
              className={`ml-auto text-xs font-medium px-3 py-1 rounded-full ${
                isOutOfStock
                  ? 'bg-red-50 text-red-600'
                  : product.stock <= 5
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isOutOfStock
                ? 'Out of Stock'
                : product.stock <= 5
                  ? `Only ${product.stock} left`
                  : 'In Stock • Ready to Ship'}
            </span>
          </div>

          <p className="text-secondary mb-8 leading-relaxed text-base md:text-lg">
            {product.description ||
              'A delicate blend of elegance and charm crafted with anti-tarnish 18k gold finish.'}
          </p>

          <ul className="mb-8 text-primary space-y-2.5 text-sm">
            <li className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-gold" /> Anti-tarnish &amp; waterproof everyday finish
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-gold" /> Hypoallergenic &amp; nickel-free core
            </li>
            <li className="flex items-center gap-3">
              <Truck className="w-4 h-4 text-gold" /> Complimentary insured shipping above ₹999
            </li>
          </ul>

          <div className="flex flex-wrap gap-4 mt-auto">
            <div className="flex items-center border border-gray-200 bg-white rounded-[14px] px-2">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-3 text-secondary hover:text-primary cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-medium">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                aria-label="Increase quantity"
                className="p-3 text-secondary hover:text-primary cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <Button
              className="flex-1 h-14 text-base"
              disabled={isOutOfStock}
              onClick={handleAddToCart}
            >
              <ShoppingBag className="w-5 h-5" />
              {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
            </Button>

            <Button
              variant="secondary"
              onClick={() => {
                toggleWishlist(product.id);
                pushToast(
                  isWishlisted ? 'Removed from wishlist' : 'Saved to wishlist',
                  'info'
                );
              }}
              aria-label="Toggle wishlist"
              className={`w-14 h-14 p-0 ${isWishlisted ? 'bg-gold text-white' : ''}`}
            >
              <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-current' : ''}`} />
            </Button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-12">
        <div className="flex gap-8 sm:gap-12 border-b border-blush/30 mb-8 overflow-x-auto">
          {(['description', 'additional', 'reviews'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`pb-4 font-heading text-lg sm:text-xl transition-colors relative whitespace-nowrap cursor-pointer ${
                activeTab === tab ? 'text-primary' : 'text-secondary hover:text-primary/70'
              }`}
            >
              {tab === 'additional'
                ? 'Specifications'
                : tab === 'reviews'
                  ? `Reviews (${reviews.length})`
                  : 'Description'}
              {activeTab === tab && (
                <motion.div layoutId="productActiveTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-gold" />
              )}
            </button>
          ))}
        </div>

        <div className="min-h-[200px]">
          <AnimatePresence mode="wait">
            {activeTab === 'description' && (
              <motion.div
                key="desc"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="max-w-3xl text-secondary leading-relaxed space-y-4"
              >
                <p>{product.description}</p>
                <p>
                  Delivered in our signature Veloura velvet keepsake pouch with care card and anti-tarnish warranty coverage.
                </p>
              </motion.div>
            )}

            {activeTab === 'additional' && (
              <motion.div
                key="add"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="max-w-2xl bg-white rounded-2xl border border-blush/25 p-6"
              >
                <div className="flex justify-between py-3 border-b border-blush/20">
                  <span className="text-secondary">Material</span>
                  <span className="text-primary font-medium">{product.material || '18k Gold Plated Brass'}</span>
                </div>
                <div className="flex justify-between py-3 border-b border-blush/20">
                  <span className="text-secondary">Weight</span>
                  <span className="text-primary font-medium">{product.weight || '12g'}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-secondary">Dimensions</span>
                  <span className="text-primary font-medium">{product.dimensions || 'Standard Fit'}</span>
                </div>
              </motion.div>
            )}

            {activeTab === 'reviews' && (
              <motion.div
                key="rev"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="grid grid-cols-1 lg:grid-cols-3 gap-8"
              >
                <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
                  {reviews.length === 0 ? (
                    <div className="md:col-span-2 p-8 bg-white border border-blush/25 rounded-2xl text-center text-secondary">
                      <p className="font-heading text-xl text-primary mb-2">No reviews yet</p>
                      <p className="text-sm">
                        Be the first client to share your experience with {product.name}.
                      </p>
                    </div>
                  ) : (
                    reviews.map((rev) => (
                      <div key={rev.id} className="p-6 bg-white border border-blush/25 rounded-2xl shadow-sm">
                        <div className="flex justify-between items-center mb-2">
                          <p className="font-semibold text-primary">{rev.author_name}</p>
                          <span className="text-gold text-sm">{'★'.repeat(rev.rating)}</span>
                        </div>
                        {rev.title && <p className="text-sm font-medium text-primary mb-1">{rev.title}</p>}
                        <p className="text-secondary text-sm leading-relaxed">{rev.comment}</p>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleSubmitReview}
                  className="bg-white border border-blush/30 rounded-2xl p-6 space-y-4 h-fit"
                >
                  <h3 className="font-heading text-xl text-primary">Write a Review</h3>
                  <Input
                    label="Your Name"
                    placeholder="Your Name"
                    value={reviewForm.author_name}
                    onChange={(e) => setReviewForm({ ...reviewForm, author_name: e.target.value })}
                    required
                  />
                  <div>
                    <label
                      htmlFor="review-rating-select"
                      className="block text-xs uppercase tracking-wider text-secondary mb-1.5"
                    >
                      Rating
                    </label>
                    <select
                      id="review-rating-select"
                      value={reviewForm.rating}
                      onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                      className="w-full bg-white border border-gray-200 rounded-[12px] px-4 py-2.5 text-sm focus:outline-none focus:border-gold"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n} Stars</option>
                      ))}
                    </select>
                  </div>
                  <Input
                    label="Headline (optional)"
                    placeholder="Headline (optional)"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                  />
                  <div>
                    <label
                      htmlFor="review-comment-box"
                      className="block text-xs uppercase tracking-wider text-secondary mb-1.5"
                    >
                      Review
                    </label>
                    <textarea
                      id="review-comment-box"
                      required
                      minLength={5}
                      placeholder="Share your experience..."
                      value={reviewForm.comment}
                      onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                      className="w-full bg-white border border-gray-200 rounded-[12px] px-4 py-3 text-sm focus:outline-none focus:border-gold h-24 resize-none"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={submittingReview}>
                    {submittingReview ? 'Submitting...' : 'Post Review'}
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Section>
  );
}
