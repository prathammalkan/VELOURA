'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Heart, Menu, Search, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { useAuthStore, useCartStore, useWishlistStore } from '@/lib/store';

export default function Navbar() {
  const cartItems = useCartStore((state) => state.items);
  const cartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const wishlistCount = useWishlistStore((state) => state.items.length);
  const user = useAuthStore((s) => s.user);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <header className="sticky top-0 z-50 bg-ivory/95 backdrop-blur-md border-b border-blush/30">
      <nav className="max-w-7xl mx-auto flex justify-between items-center px-4 sm:px-8 py-3.5">
        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          className="md:hidden p-2 rounded-lg text-primary hover:bg-blush/20 transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="relative w-28 h-9 sm:w-32 sm:h-10">
            <Image
              src="/brand/logo-light.png"
              alt="Veloura Luxury"
              fill
              className="object-contain object-left"
              priority
              sizes="140px"
            />
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <div className="hidden md:flex gap-8 items-center text-sm font-medium text-primary">
          <Link href="/" className="hover:text-gold transition-colors">
            Home
          </Link>
          <Link href="/shop" className="hover:text-gold transition-colors">
            Shop
          </Link>
          <Link href="/track" className="hover:text-gold transition-colors">
            Track Order
          </Link>
          <Link href="/help" className="hover:text-gold transition-colors">
            Help
          </Link>
          {user?.is_admin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/15 text-gold border border-gold/30 hover:bg-gold hover:text-white transition-colors text-xs font-semibold"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </Link>
          )}
        </div>

        {/* Right Utility Icons */}
        <div className="flex gap-3 sm:gap-5 items-center">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search jewelry"
            className="p-2 rounded-full hover:bg-blush/20 text-primary hover:text-gold transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <Link
            href="/account?tab=wishlist"
            aria-label="Wishlist"
            className="relative p-2 rounded-full hover:bg-blush/20 text-primary hover:text-gold transition-colors"
          >
            <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
            {wishlistCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-blossom text-primary font-semibold text-[10px] rounded-full h-4 w-4 flex items-center justify-center">
                {wishlistCount}
              </span>
            )}
          </Link>

          <Link
            href="/cart"
            aria-label="Shopping bag"
            className="relative p-2 rounded-full hover:bg-blush/20 text-primary hover:text-gold transition-colors"
          >
            <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-gold text-white font-semibold text-[10px] rounded-full h-4 w-4 flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>

          <Link
            href={user ? '/account' : '/login'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-gold transition-colors pl-1"
          >
            <User className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="hidden sm:inline">
              {user ? user.name?.split(' ')[0] || 'Account' : 'Login'}
            </span>
          </Link>
        </div>
      </nav>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-blush/20 bg-white/95 px-4 sm:px-8 py-3">
          <form onSubmit={handleSearch} className="max-w-2xl mx-auto flex gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rings, necklaces, pearl drops..."
              autoFocus
              className="flex-1 bg-ivory border border-blush/40 rounded-xl px-4 py-2 text-sm text-primary focus:outline-none focus:border-gold"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-gold text-white text-sm font-medium hover:brightness-110 transition cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-blush/20 bg-ivory px-6 py-4 flex flex-col gap-3 text-sm font-medium">
          <Link href="/" onClick={() => setMobileOpen(false)} className="py-2 hover:text-gold">
            Home
          </Link>
          <Link href="/shop" onClick={() => setMobileOpen(false)} className="py-2 hover:text-gold">
            Shop Collection
          </Link>
          <Link href="/track" onClick={() => setMobileOpen(false)} className="py-2 hover:text-gold">
            Track Order
          </Link>
          <Link href="/help" onClick={() => setMobileOpen(false)} className="py-2 hover:text-gold">
            Help & Support
          </Link>
          <Link
            href={user ? '/account' : '/login'}
            onClick={() => setMobileOpen(false)}
            className="py-2 hover:text-gold"
          >
            {user ? 'My Account' : 'Sign In / Register'}
          </Link>
          {user?.is_admin && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="py-2 text-gold font-semibold flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" /> Admin Command Center
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
