'use client';
import Button from './Button';
import { useCartStore, useToastStore, useWishlistStore } from '@/lib/store';
import Link from 'next/link';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { Heart, ShoppingBag } from 'lucide-react';

interface ProductCardProps {
  id: string;
  name: string;
  price: number;
  compareAtPrice?: number | null;
  category?: string;
  image?: string;
  stock?: number;
  isFeatured?: boolean;
  isBestseller?: boolean;
}

export default function ProductCard({
  id,
  name,
  price,
  compareAtPrice,
  category,
  image = '',
  stock = 25,
  isBestseller,
}: ProductCardProps) {
  const addToCart = useCartStore((state) => state.addToCart);
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist);
  const isWishlisted = useWishlistStore((state) => state.items.includes(id));
  const pushToast = useToastStore((state) => state.push);

  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;

  const handleAdd = () => {
    if (isOutOfStock) return;
    addToCart({ id, name, price, quantity: 1, image }, stock);
    pushToast(`${name} added to your bag`);
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    toggleWishlist(id);
    pushToast(
      isWishlisted ? `Removed ${name} from wishlist` : `Saved ${name} to wishlist`,
      'info'
    );
  };

  return (
    <motion.div
      whileHover={{ y: -6, boxShadow: '0 20px 40px rgba(0,0,0,0.08)' }}
      initial={{ opacity: 0, scale: 0.97 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35 }}
      className="bg-white rounded-[16px] shadow-[0_10px_30px_rgba(0,0,0,0.05)] border border-blush/20 overflow-hidden flex flex-col group"
    >
      <Link href={`/product/${id}`} className="aspect-[4/5] bg-blush/20 relative overflow-hidden block">
        {image ? (
          <Image
            src={image}
            alt={name}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-blush/30 to-lavender/30 flex items-center justify-center text-secondary/40 text-xs">
            Veloura
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
          {isOutOfStock && (
            <span className="bg-primary/90 text-ivory text-[11px] px-2.5 py-1 rounded-full font-medium">
              Sold Out
            </span>
          )}
          {!isOutOfStock && isLowStock && (
            <span className="bg-blush text-primary text-[11px] px-2.5 py-1 rounded-full font-medium">
              Only {stock} left
            </span>
          )}
          {!isOutOfStock && !isLowStock && isBestseller && (
            <span className="bg-gold/95 text-white text-[11px] px-2.5 py-1 rounded-full font-medium">
              Bestseller
            </span>
          )}
        </div>

        {/* Wishlist Heart */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          onClick={handleWishlist}
          aria-label={isWishlisted ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm hover:bg-white transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-secondary'}`}
          />
        </motion.button>

        <div className="absolute inset-x-0 bottom-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-t from-black/35 to-transparent flex justify-center">
          <span className="bg-white/95 text-primary text-xs font-medium px-4 py-1.5 rounded-full shadow-sm">
            View Details
          </span>
        </div>
      </Link>

      <div className="p-4 flex-grow flex flex-col">
        {category && (
          <span className="text-[11px] uppercase tracking-widest text-secondary/70 mb-1">
            {category}
          </span>
        )}
        <Link href={`/product/${id}`} className="hover:text-gold transition-colors">
          <h3 className="font-heading text-lg leading-snug line-clamp-1 mb-1">{name}</h3>
        </Link>
        <div className="flex items-center gap-2 mb-4">
          <p className="text-primary font-semibold">₹{price.toLocaleString()}</p>
          {compareAtPrice && compareAtPrice > price && (
            <p className="text-secondary/60 text-xs line-through">₹{compareAtPrice.toLocaleString()}</p>
          )}
        </div>
        <Button
          size="sm"
          className="mt-auto w-full"
          disabled={isOutOfStock}
          onClick={handleAdd}
        >
          <ShoppingBag className="w-4 h-4" />
          {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
        </Button>
      </div>
    </motion.div>
  );
}
