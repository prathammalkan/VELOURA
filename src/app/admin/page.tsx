'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react';
import Section from '@/components/ui/Section';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import AdminAnalytics from '@/components/admin/AdminAnalytics';
import AdminOrders from '@/components/admin/AdminOrders';
import AdminProducts from '@/components/admin/AdminProducts';
import AdminMarketingAndUsers from '@/components/admin/AdminMarketingAndUsers';
import AdminSettingsAndAudit from '@/components/admin/AdminSettingsAndAudit';
import { useAuthStore, useProductStore, useSettingsStore, useToastStore } from '@/lib/store';
import type {
  AdminAuditLog,
  Category,
  Coupon,
  NewsletterSubscriber,
  Order,
  Product,
  Review,
  StoreSettings,
  UserProfile,
} from '@/lib/types';

type AdminTab = 'dashboard' | 'orders' | 'products' | 'marketing' | 'users' | 'settings';

export default function AdminPage() {
  const { user, session, login, logout, loading: authLoading, getAccessToken } = useAuthStore();
  const fetchPublicProducts = useProductStore((s) => s.fetchProducts);
  const { settings, setSettings } = useSettingsStore();
  const pushToast = useToastStore((s) => s.push);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [loadingOverview, setLoadingOverview] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [adminSettings, setAdminSettings] = useState<StoreSettings>(settings);

  const token = session?.access_token || null;

  const loadAdminOverview = useCallback(async () => {
    const accessToken = await getAccessToken();
    if (!accessToken) return;
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setProducts(data.products || []);
        setCategories(data.categories || []);
        setCoupons(data.coupons || []);
        setUsers(data.users || []);
        setReviews(data.reviews || []);
        setSubscribers(data.subscribers || []);
        setAuditLogs(data.auditLogs || []);
        if (data.settings) {
          setAdminSettings(data.settings);
          setSettings(data.settings);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || 'Could not load admin overview', 'error');
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [getAccessToken, pushToast, setSettings]);

  useEffect(() => {
    if (!user?.is_admin) return;
    let active = true;
    const timer = setTimeout(() => {
      if (active) void loadAdminOverview();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, loadAdminOverview]);

  const handleRefreshAll = async () => {
    await Promise.all([loadAdminOverview(), fetchPublicProducts(true)]);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    const { error } = await login(loginEmail.trim(), loginPassword);
    setIsLoggingIn(false);

    if (error) {
      setLoginError(error);
      return;
    }
    const currentUser = useAuthStore.getState().user;
    if (!currentUser?.is_admin) {
      setLoginError('Access denied. Administrator clearance is required.');
      await logout();
    } else {
      pushToast('Authenticated to Admin Command Center');
    }
  };

  if (authLoading) {
    return (
      <Section className="py-20 text-center">
        <p className="text-secondary">Verifying security clearance...</p>
      </Section>
    );
  }

  // ─── Admin Login Gate ──────────────────────────────────────────────────────
  if (!user || !user.is_admin) {
    return (
      <Section className="py-16">
        <div className="max-w-md mx-auto bg-white p-8 sm:p-10 rounded-3xl border border-blush/30 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-gold/15 text-gold flex items-center justify-center mx-auto mb-5">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-heading text-3xl mb-2 text-center text-primary">Admin Command Center</h1>
          <p className="text-center text-secondary text-sm mb-8">
            JWT &amp; Row-Level Security protected portal
          </p>

          {loginError && (
            <p className="text-red-600 text-sm mb-4 text-center bg-red-50 border border-red-100 p-3 rounded-xl">
              {loginError}
            </p>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Administrator Email"
              placeholder="admin@veloura.com"
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              required
            />
            <Input
              label="Password"
              placeholder="••••••••"
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />
            <Button type="submit" className="w-full" disabled={isLoggingIn}>
              {isLoggingIn ? 'Verifying Clearance...' : 'Authorize & Enter'}
            </Button>
          </form>
        </div>
      </Section>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'dashboard', label: 'Overview & Analytics', icon: BarChart3 },
    { id: 'orders', label: `Orders & Payments (${orders.length})`, icon: ShoppingBag },
    { id: 'products', label: `Catalog & Stock (${products.length})`, icon: Package },
    { id: 'marketing', label: 'Coupons & Reviews', icon: Tag },
    { id: 'users', label: `Customers & RBAC (${users.length})`, icon: Users },
    { id: 'settings', label: 'Settings & Audit', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <div className="flex flex-col lg:flex-row gap-8 min-h-[70vh]">
        {/* Sidebar */}
        <aside className="w-full lg:w-68 flex-shrink-0">
          <div className="bg-white p-5 rounded-3xl border border-blush/30 shadow-sm sticky top-24 space-y-5">
            <div className="border-b border-blush/20 pb-4">
              <div className="flex items-center gap-2 text-gold text-xs uppercase tracking-widest font-semibold mb-1">
                <ShieldCheck className="w-4 h-4" /> Admin Verified
              </div>
              <h2 className="font-heading text-xl text-primary truncate">{user.name}</h2>
              <p className="text-xs text-secondary truncate">{user.email}</p>
            </div>

            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-gold text-white font-medium shadow-xs'
                        : 'text-secondary hover:bg-blush/20 hover:text-primary'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-blush/20 flex flex-col gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={handleRefreshAll}
                disabled={loadingOverview}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
                {loadingOverview ? 'Syncing...' : 'Sync Live Data'}
              </Button>
              <button
                type="button"
                onClick={() => logout()}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-medium text-red-500 hover:bg-red-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0">
          {activeTab === 'dashboard' && (
            <AdminAnalytics
              orders={orders}
              products={products}
              users={users}
              onNavigateTab={(t) => setActiveTab(t as AdminTab)}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrders
              orders={orders}
              token={token}
              onRefresh={handleRefreshAll}
              onToast={pushToast}
            />
          )}

          {activeTab === 'products' && (
            <AdminProducts
              products={products}
              categories={categories}
              token={token}
              onRefresh={handleRefreshAll}
              onToast={pushToast}
            />
          )}

          {activeTab === 'marketing' && (
            <AdminMarketingAndUsers
              mode="marketing"
              coupons={coupons}
              reviews={reviews}
              subscribers={subscribers}
              users={users}
              orders={orders}
              currentUserId={user.id}
              token={token}
              onRefresh={handleRefreshAll}
              onToast={pushToast}
            />
          )}

          {activeTab === 'users' && (
            <AdminMarketingAndUsers
              mode="users"
              coupons={coupons}
              reviews={reviews}
              subscribers={subscribers}
              users={users}
              orders={orders}
              currentUserId={user.id}
              token={token}
              onRefresh={handleRefreshAll}
              onToast={pushToast}
            />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsAndAudit
              settings={adminSettings}
              auditLogs={auditLogs}
              token={token}
              onRefresh={handleRefreshAll}
              onSettingsSaved={(next) => {
                setAdminSettings(next);
                setSettings(next);
              }}
              onToast={pushToast}
            />
          )}
        </div>
      </div>
    </div>
  );
}
