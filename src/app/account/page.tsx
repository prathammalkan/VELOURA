'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Download, Heart, Package, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import Section from '@/components/ui/Section';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import {
  useAuthStore,
  useCartStore,
  useOrderStore,
  useProductStore,
  useToastStore,
  useWishlistStore,
} from '@/lib/store';

function AccountContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'dashboard';

  const { user, logout, updateProfile, loading: authLoading, getAccessToken } = useAuthStore();
  const { orders, fetchOrders, loading: ordersLoading } = useOrderStore();
  const products = useProductStore((s) => s.products);
  const { items: wishlistIds, toggleWishlist } = useWishlistStore();
  const addToCart = useCartStore((s) => s.addToCart);
  const pushToast = useToastStore((s) => s.push);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [profileDraft, setProfileDraft] = useState<{
    name?: string;
    phone?: string;
    address?: string;
    city?: string;
    pincode?: string;
  }>({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const profileForm = {
    name: profileDraft.name ?? user?.name ?? '',
    phone: profileDraft.phone ?? user?.phone ?? user?.address?.phone ?? '',
    address: profileDraft.address ?? user?.address?.address ?? '',
    city: profileDraft.city ?? user?.address?.city ?? '',
    pincode: profileDraft.pincode ?? user?.address?.pincode ?? '',
  };

  useEffect(() => {
    if (user) {
      fetchOrders();
    }
  }, [user, fetchOrders]);

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  if (authLoading) {
    return (
      <Section className="py-16 text-center">
        <p className="text-secondary">Loading your account...</p>
      </Section>
    );
  }

  // Allow guests to view & manage their localStorage wishlist without forced login
  if (!user) {
    return (
      <Section title={activeTab === 'wishlist' ? 'Saved Wishlist' : 'My Account'}>
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="flex justify-center gap-3">
            <Button
              size="sm"
              variant={activeTab === 'wishlist' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('wishlist')}
            >
              <Heart className="w-4 h-4" /> Saved Wishlist ({wishlistedProducts.length})
            </Button>
            <Button
              size="sm"
              variant={activeTab !== 'wishlist' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('dashboard')}
            >
              Account &amp; Guest Tracking
            </Button>
          </div>

          {activeTab === 'wishlist' ? (
            wishlistedProducts.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-blush/30 text-center max-w-md mx-auto">
                <Heart className="w-10 h-10 text-gold mx-auto mb-3" />
                <p className="text-secondary mb-5">Your wishlist is empty. Save your favourite pieces as you browse.</p>
                <Link href="/shop"><Button size="sm">Explore Collection</Button></Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {wishlistedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-blush/30 overflow-hidden shadow-sm flex flex-col"
                  >
                    <Link href={`/product/${p.id}`} className="aspect-[4/3] relative bg-blush/20 block">
                      {p.image && (
                        <Image src={p.image} alt={p.name} fill className="object-cover" sizes="300px" />
                      )}
                    </Link>
                    <div className="p-4 flex-1 flex flex-col">
                      <h4 className="font-heading text-lg text-primary truncate">{p.name}</h4>
                      <p className="text-gold font-medium text-sm mb-4">₹{p.price.toLocaleString()}</p>
                      <div className="flex gap-2 mt-auto">
                        <Button
                          size="sm"
                          className="flex-1"
                          disabled={p.stock <= 0}
                          onClick={() => {
                            addToCart(
                              {
                                id: p.id,
                                name: p.name,
                                price: p.price,
                                quantity: 1,
                                image: p.image,
                              },
                              p.stock
                            );
                            pushToast(`Moved ${p.name} to bag`);
                          }}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" /> Move to Bag
                        </Button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          aria-label={`Remove ${p.name} from wishlist`}
                          className="p-2.5 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="text-center max-w-md mx-auto bg-white p-10 rounded-2xl border border-blush/30 shadow-sm">
              <p className="mb-6 text-secondary">
                Sign in to view your order history and saved shipping preferences, or track a guest order below.
              </p>
              <div className="flex flex-col gap-3">
                <Button onClick={() => router.push('/login')}>Sign In / Create Account</Button>
                <Link href="/track">
                  <Button variant="secondary" className="w-full">Track Guest Order</Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </Section>
    );
  }

  const totalSpent = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const { error } = await updateProfile({
      name: profileForm.name.trim(),
      phone: profileForm.phone.trim(),
      address: {
        address: profileForm.address.trim(),
        city: profileForm.city.trim(),
        pincode: profileForm.pincode.trim(),
        phone: profileForm.phone.trim(),
      },
    });
    setSavingProfile(false);
    if (error) {
      pushToast(error, 'error');
    } else {
      pushToast('Profile & default address updated');
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        pushToast('Please sign in again to export your data.', 'error');
        return;
      }
      const res = await fetch('/api/account', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error || 'Could not export data', 'error');
        return;
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `veloura-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('Personal data exported');
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        'Are you sure you want to permanently erase your Veloura account and personal profile details? This action cannot be undone.'
      )
    ) {
      return;
    }
    setDeletingAccount(true);
    try {
      const token = await getAccessToken();
      if (!token) return;
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error || 'Unable to delete account', 'error');
        return;
      }
      pushToast(json.message || 'Account erased');
      await logout();
      router.push('/');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <Section className="py-10">
      <div className="flex flex-col md:flex-row gap-8 min-h-[60vh]">
        {/* Sidebar */}
        <aside className="w-full md:w-64 flex-shrink-0">
          <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm sticky top-24">
            <div className="border-b border-blush/25 pb-4 mb-4">
              <h3 className="font-heading text-xl text-primary truncate">{user.name}</h3>
              <p className="text-xs text-secondary truncate">{user.email}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              {[
                { id: 'dashboard', label: 'Overview' },
                { id: 'orders', label: `Orders (${orders.length})` },
                { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})` },
                { id: 'settings', label: 'Profile & Privacy' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`text-left px-4 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-gold text-white font-medium'
                      : 'hover:bg-blush/20 text-secondary'
                  }`}
                >
                  {t.label}
                </button>
              ))}

              {user.is_admin && (
                <Link
                  href="/admin"
                  className="mt-2 px-4 py-2.5 rounded-xl text-sm bg-gold/10 text-gold font-semibold flex items-center gap-2 hover:bg-gold hover:text-white transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" /> Admin Panel
                </Link>
              )}

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  router.push('/');
                }}
                className="text-left px-4 py-2.5 rounded-xl text-sm text-red-500 hover:bg-red-50 mt-3 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1">
          {activeTab === 'dashboard' && (
            <div>
              <h2 className="font-heading text-3xl mb-6 text-primary">Welcome back, {user.name.split(' ')[0]}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
                <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
                  <p className="text-xs uppercase tracking-wider text-secondary mb-2">Total Orders</p>
                  <p className="text-3xl font-heading text-primary">{orders.length}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
                  <p className="text-xs uppercase tracking-wider text-secondary mb-2">Total Spend</p>
                  <p className="text-3xl font-heading text-gold">₹{totalSpent.toLocaleString()}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
                  <p className="text-xs uppercase tracking-wider text-secondary mb-2">Saved Wishlist</p>
                  <p className="text-3xl font-heading text-primary">{wishlistedProducts.length}</p>
                </div>
              </div>

              {orders.length > 0 && (
                <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-heading text-xl text-primary">Latest Order</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs text-gold hover:underline cursor-pointer"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-primary">
                        {orders[0].order_number || `Order #${orders[0].id.slice(0, 8)}`}
                      </p>
                      <p className="text-secondary text-xs">
                        {new Date(orders[0].created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-lavender/40 text-primary text-xs font-medium">
                      {orders[0].status}
                    </span>
                    <p className="font-semibold text-primary">
                      ₹{Number(orders[0].total).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div>
              <h3 className="font-heading text-2xl mb-6 text-primary">Order History</h3>
              {ordersLoading ? (
                <p className="text-secondary">Loading orders...</p>
              ) : orders.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-blush/25 text-center">
                  <Package className="w-10 h-10 text-gold mx-auto mb-3" />
                  <p className="text-secondary mb-5">You haven&apos;t placed any orders yet.</p>
                  <Link href="/shop"><Button size="sm">Start Shopping</Button></Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((o) => (
                    <div
                      key={o.id}
                      className="bg-white border border-blush/30 p-6 rounded-2xl shadow-sm space-y-4"
                    >
                      <div className="flex flex-wrap justify-between items-start gap-4 border-b border-blush/20 pb-4">
                        <div>
                          <p className="font-heading text-lg text-primary font-semibold">
                            {o.order_number || `Order #${o.id.slice(0, 8)}`}
                          </p>
                          <p className="text-secondary text-xs">
                            Placed {new Date(o.created_at).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 bg-lavender/35 text-primary rounded-full text-xs font-medium">
                            {o.status}
                          </span>
                          <span className="px-3 py-1 bg-ivory border border-blush/40 text-secondary rounded-full text-xs">
                            Payment: {o.payment_status}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 text-sm">
                        {(o.items || []).map((item, idx) => (
                          <div key={idx} className="flex justify-between text-secondary">
                            <span>
                              {item.quantity} × {item.name}
                            </span>
                            <span className="text-primary">
                              ₹{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap justify-between items-center pt-3 border-t border-blush/20 text-sm">
                        <div className="text-xs text-secondary">
                          {o.tracking_number ? (
                            <span>Tracking ID: <strong className="text-primary">{o.tracking_number}</strong></span>
                          ) : (
                            <span>Tracking number will appear once dispatched.</span>
                          )}
                        </div>
                        <p className="font-heading text-xl text-gold font-semibold">
                          Total: ₹{Number(o.total).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div>
              <h3 className="font-heading text-2xl mb-6 text-primary">Your Saved Wishlist</h3>
              {wishlistedProducts.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-blush/25 text-center">
                  <p className="text-secondary mb-5">No saved pieces yet.</p>
                  <Link href="/shop"><Button size="sm">Browse Collection</Button></Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {wishlistedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl border border-blush/30 overflow-hidden shadow-sm flex flex-col"
                    >
                      <Link href={`/product/${p.id}`} className="aspect-[4/3] relative bg-blush/20 block">
                        {p.image && (
                          <Image src={p.image} alt={p.name} fill className="object-cover" sizes="300px" />
                        )}
                      </Link>
                      <div className="p-4 flex-1 flex flex-col">
                        <h4 className="font-heading text-lg text-primary truncate">{p.name}</h4>
                        <p className="text-gold font-medium text-sm mb-4">₹{p.price.toLocaleString()}</p>
                        <div className="flex gap-2 mt-auto">
                          <Button
                            size="sm"
                            className="flex-1"
                            disabled={p.stock <= 0}
                            onClick={() => {
                              addToCart(
                                {
                                  id: p.id,
                                  name: p.name,
                                  price: p.price,
                                  quantity: 1,
                                  image: p.image,
                                },
                                p.stock
                              );
                              pushToast(`Moved ${p.name} to bag`);
                            }}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" /> Move to Bag
                          </Button>
                          <button
                            type="button"
                            onClick={() => toggleWishlist(p.id)}
                            aria-label="Remove from wishlist"
                            className="p-2.5 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-8 max-w-2xl">
              <div>
                <h3 className="font-heading text-2xl mb-6 text-primary">Profile &amp; Saved Address</h3>
                <form
                  onSubmit={handleSaveProfile}
                  className="bg-white p-8 rounded-2xl border border-blush/30 shadow-sm space-y-4"
                >
                  <Input
                    label="Full Name"
                    value={profileForm.name}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                  <Input
                    label="Phone Number"
                    value={profileForm.phone}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 9876543210"
                  />
                  <Input
                    label="Default Delivery Address"
                    value={profileForm.address}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Street, apartment, landmark"
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="City"
                      value={profileForm.city}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, city: e.target.value }))}
                    />
                    <Input
                      label="Pincode"
                      value={profileForm.pincode}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, pincode: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </Button>
                </form>
              </div>

              {/* DPDP Act 2023 Self-Service Privacy Controls */}
              <div className="bg-white p-8 rounded-2xl border border-blush/30 shadow-sm space-y-4">
                <h4 className="font-heading text-xl text-primary">Your Privacy &amp; Data Rights (DPDP Act 2023)</h4>
                <p className="text-sm text-secondary">
                  Export a machine-readable copy of your profile and order history, or request account erasure. Read our{' '}
                  <Link href="/privacy" className="text-gold underline">Privacy Policy</Link> for details.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleExportData}
                    disabled={exportingData}
                  >
                    <Download className="w-4 h-4" />
                    {exportingData ? 'Preparing...' : 'Download My Data (JSON)'}
                  </Button>
                  {!user.is_admin && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={handleDeleteAccount}
                      disabled={deletingAccount}
                    >
                      <Trash2 className="w-4 h-4" />
                      {deletingAccount ? 'Erasing...' : 'Erase My Account'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

export default function Account() {
  return (
    <Suspense fallback={<Section className="py-16 text-center"><p>Loading account...</p></Section>}>
      <AccountContent />
    </Suspense>
  );
}
