'use client';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Section from '@/components/ui/Section';
import ProductCard from '@/components/ui/ProductCard';
import Input from '@/components/ui/Input';
import { useProductStore } from '@/lib/store';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import type { Category, Product } from '@/lib/types';

interface ShopClientProps {
  initialProducts: Product[];
  initialCategories: Category[];
}

export default function ShopClient({ initialProducts, initialCategories }: ShopClientProps) {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';
  const initialSort = searchParams.get('sort') || 'featured';

  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState(initialSort);
  const [maxPrice, setMaxPrice] = useState(25000);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const storeProducts = useProductStore((s) => s.products);
  const storeCategories = useProductStore((s) => s.categories);
  const storeLoaded = useProductStore((s) => s.loaded);

  const products = storeLoaded ? storeProducts : initialProducts;
  const categories = storeLoaded ? storeCategories : initialCategories;

  const categoryNames = useMemo(() => {
    const names = new Set<string>(['All']);
    categories.filter((c) => c.is_active !== false).forEach((c) => names.add(c.name));
    products.forEach((p) => {
      if (p.category) names.add(p.category);
    });
    return Array.from(names);
  }, [categories, products]);

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (p.is_active === false) return false;
      if (category !== 'All' && p.category.toLowerCase() !== category.toLowerCase()) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (p.price > maxPrice) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matches =
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'bestseller') return Number(b.is_bestseller) - Number(a.is_bestseller);
      if (sortBy === 'newest') {
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      }
      return Number(b.is_featured) - Number(a.is_featured);
    });
  }, [products, category, inStockOnly, maxPrice, search, sortBy]);

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setSortBy('featured');
    setMaxPrice(25000);
    setInStockOnly(false);
  };

  return (
    <Section
      title="Shop Our Collection"
      subtitle="Crafted in small batches with 18k gold vermeil and hypoallergenic cores."
    >
      <div className="flex flex-col lg:flex-row gap-10">
        {/* Mobile Collapsible Filter Trigger */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className="w-full flex items-center justify-between bg-white px-5 py-3.5 rounded-2xl border border-blush/30 shadow-sm text-sm font-medium text-primary cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-gold" />
              Filter &amp; Categories ({category})
            </span>
            <ChevronDown className={`w-4 h-4 text-gold transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Sidebar Filters */}
        <aside className={`w-full lg:w-72 flex-shrink-0 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm sticky top-24 space-y-6">
            <div className="flex items-center justify-between border-b border-blush/20 pb-3">
              <span className="font-heading text-lg flex items-center gap-2 text-primary">
                <SlidersHorizontal className="w-4 h-4 text-gold" /> Refine
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-gold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            </div>

            <div>
              <Input
                label="Search"
                placeholder="Search pieces..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div>
              <h3 className="text-xs uppercase tracking-wider text-secondary font-medium mb-3">
                Categories
              </h3>
              <div className="flex flex-wrap lg:flex-col gap-2">
                {categoryNames.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`text-left px-3.5 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
                      category.toLowerCase() === c.toLowerCase()
                        ? 'bg-gold text-white font-medium'
                        : 'hover:bg-blush/20 text-secondary'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-secondary mb-2">
                <label htmlFor="shop-max-price" className="uppercase tracking-wider font-medium">
                  Max Price
                </label>
                <span className="text-primary font-semibold">₹{maxPrice.toLocaleString()}</span>
              </div>
              <input
                id="shop-max-price"
                type="range"
                min={500}
                max={25000}
                step={250}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-gold cursor-pointer"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-primary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded accent-gold w-4 h-4"
              />
              In stock only
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-blush/25">
            <p className="text-sm text-secondary">
              Showing <span className="font-semibold text-primary">{filtered.length}</span>{' '}
              {filtered.length === 1 ? 'piece' : 'pieces'}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="shop-sort" className="text-xs uppercase tracking-wider text-secondary">
                Sort:
              </label>
              <select
                id="shop-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-white border border-gray-200 rounded-xl px-3.5 py-2 text-sm text-primary focus:outline-none focus:border-gold"
              >
                <option value="featured">Featured</option>
                <option value="bestseller">Best Sellers</option>
                <option value="newest">Newest Arrivals</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-blush/25 p-12 text-center">
              <p className="font-heading text-2xl text-primary mb-2">No matching pieces found</p>
              <p className="text-secondary text-sm mb-6">
                Try clearing filters or exploring another category.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-6 py-2.5 rounded-xl bg-gold text-white text-sm font-medium hover:brightness-110 cursor-pointer"
              >
                Show All Jewellery
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-7">
              {filtered.map((p) => (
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
          )}
        </div>
      </div>
    </Section>
  );
}
