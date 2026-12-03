import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { defaultStoreSettings, fallbackCategories, fallbackProducts } from '@/lib/data';
import type { Category, Product, Review, StoreSettings } from '@/lib/types';

function createPublicServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeServerProduct(raw: Record<string, unknown>): Product {
  return {
    id: String(raw.id),
    name: String(raw.name || ''),
    description: String(raw.description || ''),
    price: Number(raw.price || 0),
    compare_at_price: raw.compare_at_price != null ? Number(raw.compare_at_price) : null,
    category: String(raw.category || 'Uncategorized'),
    image: String(raw.image || ''),
    images: Array.isArray(raw.images) ? (raw.images as string[]) : [],
    sku: raw.sku ? String(raw.sku) : null,
    stock: raw.stock != null ? Number(raw.stock) : 25,
    low_stock_threshold: raw.low_stock_threshold != null ? Number(raw.low_stock_threshold) : 5,
    is_featured: Boolean(raw.is_featured),
    is_bestseller: Boolean(raw.is_bestseller),
    is_active: raw.is_active !== false,
    material: raw.material ? String(raw.material) : '18k Gold Plated Brass',
    weight: raw.weight ? String(raw.weight) : '12g',
    dimensions: raw.dimensions ? String(raw.dimensions) : 'Standard Fit',
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

export async function fetchServerCatalog(): Promise<{
  products: Product[];
  categories: Category[];
}> {
  const supabase = createPublicServerClient();
  if (!supabase) {
    return { products: fallbackProducts, categories: fallbackCategories };
  }

  try {
    const [prodRes, catRes] = await Promise.all([
      supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('categories')
        .select('id, name, slug, description, image_url, display_order, is_active')
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
    ]);

    const products =
      Array.isArray(prodRes.data) && prodRes.data.length > 0
        ? prodRes.data.map((p) => normalizeServerProduct(p as Record<string, unknown>))
        : fallbackProducts;

    const categories =
      Array.isArray(catRes.data) && catRes.data.length > 0
        ? (catRes.data as Category[])
        : fallbackCategories;

    return { products, categories };
  } catch {
    return { products: fallbackProducts, categories: fallbackCategories };
  }
}

export async function fetchServerProductById(id: string): Promise<{
  product: Product | null;
  reviews: Review[];
}> {
  const fallback = fallbackProducts.find((p) => p.id === id) || null;
  const supabase = createPublicServerClient();
  if (!supabase) {
    return { product: fallback, reviews: [] };
  }

  try {
    const [prodRes, revRes] = await Promise.all([
      supabase.from('products').select('*').eq('id', id).eq('is_active', true).single(),
      supabase
        .from('reviews')
        .select('id, product_id, author_name, rating, title, comment, is_approved, created_at')
        .eq('product_id', id)
        .eq('is_approved', true)
        .order('created_at', { ascending: false }),
    ]);

    const product = prodRes.data
      ? normalizeServerProduct(prodRes.data as Record<string, unknown>)
      : fallback;

    const reviews = Array.isArray(revRes.data) ? (revRes.data as Review[]) : [];
    return { product, reviews };
  } catch {
    return { product: fallback, reviews: [] };
  }
}

export async function fetchServerStoreSettings(): Promise<StoreSettings> {
  const supabase = createPublicServerClient();
  if (!supabase) return defaultStoreSettings;
  try {
    const { data } = await supabase.from('store_settings').select('*').eq('id', 1).single();
    if (!data) return defaultStoreSettings;
    return { ...defaultStoreSettings, ...(data as Partial<StoreSettings>) };
  } catch {
    return defaultStoreSettings;
  }
}
