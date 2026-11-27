'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase/client';
import { defaultStoreSettings, fallbackCategories, fallbackProducts } from './data';
import type {
  CartItem,
  Category,
  Order,
  Product,
  ShippingDetails,
  StoreSettings,
  UserProfile,
} from './types';

// ─── Toast Notification Store ────────────────────────────────────────────────
export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ToastStore {
  toasts: ToastItem[];
  push: (message: string, type?: ToastItem['type']) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, type }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

// ─── Cart Store ──────────────────────────────────────────────────────────────
interface CartStore {
  items: CartItem[];
  couponCode: string | null;
  couponDiscount: number;
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, qty: number) => void;
  setCoupon: (code: string | null, discount: number) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      items: [],
      couponCode: null,
      couponDiscount: 0,
      addToCart: (item) =>
        set((state) => {
          const qty = Math.max(1, Math.min(50, item.quantity || 1));
          const existing = state.items.find((i) => i.id === item.id);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.id === item.id
                  ? { ...i, quantity: Math.min(50, i.quantity + qty), image: item.image || i.image }
                  : i
              ),
            };
          }
          return { items: [...state.items, { ...item, quantity: qty }] };
        }),
      removeFromCart: (id) =>
        set((state) => ({ items: state.items.filter((i) => i.id !== id) })),
      updateQuantity: (id, qty) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.id === id ? { ...i, quantity: Math.max(1, Math.min(50, qty)) } : i
          ),
        })),
      setCoupon: (couponCode, couponDiscount) => set({ couponCode, couponDiscount }),
      clearCart: () => set({ items: [], couponCode: null, couponDiscount: 0 }),
    }),
    { name: 'veloura-cart' }
  )
);

// ─── Wishlist Store ──────────────────────────────────────────────────────────
interface WishlistStore {
  items: string[];
  toggleWishlist: (id: string) => void;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistStore>()(
  persist(
    (set) => ({
      items: [],
      toggleWishlist: (id) =>
        set((state) => ({
          items: state.items.includes(id)
            ? state.items.filter((i) => i !== id)
            : [...state.items, id],
        })),
      clearWishlist: () => set({ items: [] }),
    }),
    { name: 'veloura-wishlist' }
  )
);

// ─── Auth Store ──────────────────────────────────────────────────────────────
interface AuthStore {
  user: UserProfile | null;
  session: Session | null;
  loading: boolean;
  initialized: boolean;
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  signup: (email: string, password: string, name: string) => Promise<{ error: string | null }>;
  updateProfile: (updates: { name?: string; phone?: string; address?: Partial<ShippingDetails> }) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;
  initialize: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

let authSubscriptionAttached = false;

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  session: null,
  loading: true,
  initialized: false,
  getAccessToken: async () => {
    const existing = get().session?.access_token;
    if (existing) return existing;
    try {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token || null;
    } catch {
      return null;
    }
  },
  login: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', data.user.id)
      .single<UserProfile>();

    if (profile && profile.is_active === false) {
      await supabase.auth.signOut();
      return { error: 'Your account has been suspended. Please contact support.' };
    }

    set({
      user: profile || {
        id: data.user.id,
        email: data.user.email || email,
        name: email.split('@')[0],
        is_admin: false,
        is_active: true,
      },
      session: data.session,
    });
    return { error: null };
  },
  signup: async (email, password, name) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) return { error: error.message };
    if (data.user) {
      // Safe upsert respecting RLS (is_admin must remain false)
      await supabase.from('users').upsert(
        {
          id: data.user.id,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          is_admin: false,
          is_active: true,
        },
        { onConflict: 'id' }
      );
      set({
        user: {
          id: data.user.id,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          is_admin: false,
          is_active: true,
        },
        session: data.session,
      });
    }
    return { error: null };
  },
  updateProfile: async (updates) => {
    const current = get().user;
    if (!current) return { error: 'Not signed in' };
    const { data, error } = await supabase
      .from('users')
      .update({
        name: updates.name ?? current.name,
        phone: updates.phone ?? current.phone ?? null,
        address: updates.address ?? current.address ?? {},
        updated_at: new Date().toISOString(),
      })
      .eq('id', current.id)
      .select()
      .single<UserProfile>();

    if (error) return { error: error.message };
    if (data) set({ user: data });
    return { error: null };
  },
  logout: async () => {
    await supabase.auth.signOut();
    set({ user: null, session: null });
  },
  initialize: async () => {
    if (get().initialized) return;
    set({ initialized: true });
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const { data: profile } = await supabase
          .from('users')
          .select('*')
          .eq('id', session.user.id)
          .single<UserProfile>();
        set({
          user: profile || {
            id: session.user.id,
            email: session.user.email || '',
            name: session.user.email?.split('@')[0] || 'Member',
            is_admin: false,
            is_active: true,
          },
          session,
          loading: false,
        });
      } else {
        set({ loading: false });
      }

      if (!authSubscriptionAttached) {
        authSubscriptionAttached = true;
        supabase.auth.onAuthStateChange(async (_event, nextSession) => {
          if (!nextSession?.user) {
            set({ user: null, session: null, loading: false });
            return;
          }
          const { data: profile } = await supabase
            .from('users')
            .select('*')
            .eq('id', nextSession.user.id)
            .single<UserProfile>();
          set({
            user: profile || {
              id: nextSession.user.id,
              email: nextSession.user.email || '',
              name: nextSession.user.email?.split('@')[0] || 'Member',
              is_admin: false,
              is_active: true,
            },
            session: nextSession,
            loading: false,
          });
        });
      }
    } catch {
      set({ loading: false });
    }
  },
}));

// ─── Order Store ─────────────────────────────────────────────────────────────
interface OrderStore {
  orders: Order[];
  loading: boolean;
  fetchOrders: () => Promise<void>;
  createOrder: (payload: {
    items: CartItem[];
    shipping: ShippingDetails;
    coupon_code?: string | null;
    payment_proof_url?: string | null;
    customer_email?: string | null;
  }) => Promise<{ data?: Order; error?: string }>;
  updateOrder: (
    id: string,
    updates: Partial<Pick<Order, 'status' | 'payment_status' | 'tracking_number' | 'admin_notes'>>
  ) => Promise<{ error?: string }>;
}

export const useOrderStore = create<OrderStore>((set) => ({
  orders: [],
  loading: false,
  fetchOrders: async () => {
    const token = await useAuthStore.getState().getAccessToken();
    if (!token) {
      set({ orders: [], loading: false });
      return;
    }
    set({ loading: true });
    try {
      const res = await fetch('/api/orders', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        set({ orders: Array.isArray(data) ? data : [], loading: false });
        return;
      }
    } catch {
      // ignore network failure
    }
    set({ loading: false });
  },
  createOrder: async (payload) => {
    const token = await useAuthStore.getState().getAccessToken();
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: payload.items.map((i) => ({ id: i.id, quantity: i.quantity })),
          shipping: payload.shipping,
          coupon_code: payload.coupon_code || null,
          payment_proof_url: payload.payment_proof_url || null,
          customer_email: payload.customer_email || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { error: json.error || 'Failed to place order' };
      }
      if (json.order) {
        set((s) => ({ orders: [json.order, ...s.orders] }));
        return { data: json.order };
      }
      return { error: 'Unexpected server response' };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Checkout failed' };
    }
  },
  updateOrder: async (id, updates) => {
    const token = await useAuthStore.getState().getAccessToken();
    if (!token) return { error: 'Unauthorized' };
    const res = await fetch('/api/orders', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, ...updates }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || 'Failed to update order' };
    set((s) => ({
      orders: s.orders.map((o) => (o.id === id ? { ...o, ...json } : o)),
    }));
    return {};
  },
}));

// ─── Product Store ───────────────────────────────────────────────────────────
interface ProductStore {
  products: Product[];
  categories: Category[];
  loading: boolean;
  fetchProducts: (includeInactive?: boolean) => Promise<void>;
  addProduct: (product: Partial<Product>) => Promise<{ data?: Product; error?: string }>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<{ data?: Product; error?: string }>;
  deleteProduct: (id: string) => Promise<{ error?: string }>;
}

function normalizeProduct(raw: Record<string, unknown>): Product {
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

export const useProductStore = create<ProductStore>((set) => ({
  products: fallbackProducts,
  categories: fallbackCategories,
  loading: false,
  fetchProducts: async (includeInactive = false) => {
    set({ loading: true });
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch(`/api/products${includeInactive ? '?includeInactive=true' : ''}`),
        fetch('/api/admin/categories'),
      ]);

      const prodData = prodRes.ok ? await prodRes.json() : null;
      const catData = catRes.ok ? await catRes.json() : null;

      set({
        products:
          Array.isArray(prodData) && prodData.length > 0
            ? prodData.map((p) => normalizeProduct(p))
            : fallbackProducts,
        categories:
          Array.isArray(catData) && catData.length > 0 ? catData : fallbackCategories,
        loading: false,
      });
    } catch {
      set({ products: fallbackProducts, categories: fallbackCategories, loading: false });
    }
  },
  addProduct: async (product) => {
    const token = await useAuthStore.getState().getAccessToken();
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(product),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || 'Failed to add product' };
    const normalized = normalizeProduct(json);
    set((s) => ({ products: [normalized, ...s.products] }));
    return { data: normalized };
  },
  updateProduct: async (id, updates) => {
    const token = await useAuthStore.getState().getAccessToken();
    const res = await fetch('/api/products', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ id, ...updates }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || 'Failed to update product' };
    const normalized = normalizeProduct(json);
    set((s) => ({
      products: s.products.map((p) => (p.id === id ? normalized : p)),
    }));
    return { data: normalized };
  },
  deleteProduct: async (id) => {
    const token = await useAuthStore.getState().getAccessToken();
    const res = await fetch(`/api/products?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || 'Failed to delete product' };
    set((s) => ({ products: s.products.filter((p) => p.id !== id) }));
    return {};
  },
}));

// ─── Store Settings Store ────────────────────────────────────────────────────
interface SettingsStore {
  settings: StoreSettings;
  loaded: boolean;
  fetchSettings: () => Promise<void>;
  setSettings: (settings: StoreSettings) => void;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: defaultStoreSettings,
  loaded: false,
  fetchSettings: async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        set({ settings: { ...defaultStoreSettings, ...data }, loaded: true });
        return;
      }
    } catch {
      // Fallback to default settings
    }
    set({ loaded: true });
  },
  setSettings: (settings) => set({ settings }),
}));
