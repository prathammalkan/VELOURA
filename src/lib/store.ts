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
export interface CouponMeta {
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  max_discount?: number | null;
}

function computeCouponDiscount(
  items: CartItem[],
  couponMeta: CouponMeta | null
): number {
  if (!couponMeta || items.length === 0) return 0;
  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  if (subtotal < (couponMeta.min_order_amount || 0)) return 0;

  let discount =
    couponMeta.discount_type === 'percent'
      ? Math.round((subtotal * couponMeta.discount_value) / 100)
      : Math.min(subtotal, couponMeta.discount_value);

  if (couponMeta.max_discount != null && couponMeta.max_discount > 0) {
    discount = Math.min(discount, couponMeta.max_discount);
  }
  return Math.max(0, discount);
}

interface CartStore {
  items: CartItem[];
  couponCode: string | null;
  couponDiscount: number;
  couponMeta: CouponMeta | null;
  addToCart: (item: CartItem, maxStock?: number) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, qty: number, maxStock?: number) => void;
  setCoupon: (code: string | null, discount: number, meta?: CouponMeta | null) => void;
  syncWithProducts: (products: Product[]) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      items: [],
      couponCode: null,
      couponDiscount: 0,
      couponMeta: null,
      addToCart: (item, maxStock) =>
        set((state) => {
          const cap = Math.max(1, Math.min(50, maxStock ?? 50));
          const qty = Math.max(1, Math.min(cap, item.quantity || 1));
          const existing = state.items.find((i) => i.id === item.id);
          const nextItems = existing
            ? state.items.map((i) =>
                i.id === item.id
                  ? { ...i, quantity: Math.min(cap, i.quantity + qty), image: item.image || i.image }
                  : i
              )
            : [...state.items, { ...item, quantity: qty }];
          return {
            items: nextItems,
            couponDiscount: state.couponMeta
              ? computeCouponDiscount(nextItems, state.couponMeta)
              : state.couponDiscount,
          };
        }),
      removeFromCart: (id) =>
        set((state) => {
          const nextItems = state.items.filter((i) => i.id !== id);
          if (nextItems.length === 0) {
            return { items: [], couponCode: null, couponDiscount: 0, couponMeta: null };
          }
          return {
            items: nextItems,
            couponDiscount: state.couponMeta
              ? computeCouponDiscount(nextItems, state.couponMeta)
              : 0,
          };
        }),
      updateQuantity: (id, qty, maxStock) =>
        set((state) => {
          const cap = Math.max(1, Math.min(50, maxStock ?? 50));
          const nextItems = state.items.map((i) =>
            i.id === id ? { ...i, quantity: Math.max(1, Math.min(cap, qty)) } : i
          );
          return {
            items: nextItems,
            couponDiscount: state.couponMeta
              ? computeCouponDiscount(nextItems, state.couponMeta)
              : state.couponDiscount,
          };
        }),
      setCoupon: (couponCode, couponDiscount, couponMeta = null) =>
        set({ couponCode, couponDiscount, couponMeta }),
      syncWithProducts: (products) =>
        set((state) => {
          if (!products.length || state.items.length === 0) return state;
          const byId = new Map(products.map((p) => [p.id, p]));
          let changed = false;
          const nextItems = state.items.map((item) => {
            const p = byId.get(item.id);
            if (!p) return item;
            const cappedQty = p.stock > 0 ? Math.min(item.quantity, p.stock, 50) : item.quantity;
            if (cappedQty !== item.quantity || p.price !== item.price) {
              changed = true;
              return { ...item, price: p.price, quantity: cappedQty };
            }
            return item;
          });
          if (!changed) return state;
          return {
            items: nextItems,
            couponDiscount: state.couponMeta
              ? computeCouponDiscount(nextItems, state.couponMeta)
              : state.couponDiscount,
          };
        }),
      clearCart: () => set({ items: [], couponCode: null, couponDiscount: 0, couponMeta: null }),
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
    paymentProof?: File | null;
    customer_email?: string | null;
    dpdp_consent?: boolean;
  }) => Promise<{ data?: Order; error?: string; warning?: string }>;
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
    const headers: HeadersInit = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const form = new FormData();
    form.set('order', JSON.stringify({
      items: payload.items.map((i) => ({ id: i.id, quantity: i.quantity })),
      shipping: payload.shipping,
      coupon_code: payload.coupon_code || null,
      customer_email: payload.customer_email || null,
      dpdp_consent: payload.dpdp_consent === true,
    }));
    if (payload.paymentProof) form.set('proof', payload.paymentProof);

    try {
      const res = await fetch('/api/orders', { method: 'POST', headers, body: form });
      const json = await res.json();
      if (!res.ok) {
        return { error: json.error || 'Failed to place order' };
      }
      if (json.order) {
        set((s) => ({ orders: [json.order, ...s.orders] }));
        return { data: json.order, warning: json.warning };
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
  loaded: boolean;
  fetchProducts: (includeInactive?: boolean) => Promise<void>;
  hydrateCatalog: (products: Product[], categories: Category[]) => void;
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
  loaded: false,
  hydrateCatalog: (products, categories) =>
    set({
      products: products.length > 0 ? products : fallbackProducts,
      categories: categories.length > 0 ? categories : fallbackCategories,
      loaded: true,
    }),
  fetchProducts: async (includeInactive = false) => {
    set({ loading: true });
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch(`/api/products${includeInactive ? '?includeInactive=true' : ''}`),
        fetch('/api/categories'),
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
        loaded: true,
      });
    } catch {
      set({ products: fallbackProducts, categories: fallbackCategories, loading: false, loaded: true });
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
