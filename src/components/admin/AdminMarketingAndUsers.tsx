'use client';
import { useMemo, useState } from 'react';
import { Check, Download, Plus, Shield, ShieldOff, Trash2, UserCheck, UserX } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import type { Coupon, NewsletterSubscriber, Order, Review, UserProfile } from '@/lib/types';

interface AdminMarketingAndUsersProps {
  mode: 'marketing' | 'users';
  coupons: Coupon[];
  reviews: Review[];
  subscribers: NewsletterSubscriber[];
  users: UserProfile[];
  orders: Order[];
  currentUserId: string;
  token: string | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function safeCsv(v: unknown): string {
  const s = String(v ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function AdminMarketingAndUsers({
  mode,
  coupons,
  reviews,
  subscribers,
  users,
  orders,
  currentUserId,
  token,
  onRefresh,
  onToast,
}: AdminMarketingAndUsersProps) {
  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: '10',
    min_order_amount: '499',
    max_discount: '',
    usage_limit: '',
  });
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [userSearch, setUserSearch] = useState('');

  const customerStats = useMemo(() => {
    const map = new Map<string, { count: number; spent: number }>();
    orders.forEach((o) => {
      if (!o.user_id || o.status === 'Cancelled') return;
      const prev = map.get(o.user_id) || { count: 0, spent: 0 };
      prev.count += 1;
      prev.spent += Number(o.total || 0);
      map.set(o.user_id, prev);
    });
    return map;
  }, [orders]);

  const filteredUsers = useMemo(() => {
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u) => u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingCoupon(true);
    try {
      const res = await fetch('/api/coupons', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: couponForm.code.trim().toUpperCase(),
          description: couponForm.description.trim(),
          discount_type: couponForm.discount_type,
          discount_value: Number(couponForm.discount_value),
          min_order_amount: Number(couponForm.min_order_amount || 0),
          max_discount: couponForm.max_discount ? Number(couponForm.max_discount) : null,
          usage_limit: couponForm.usage_limit ? Number(couponForm.usage_limit) : null,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || 'Failed to create coupon', 'error');
      } else {
        onToast(`Promo code ${json.code} created`);
        setCouponForm({
          code: '',
          description: '',
          discount_type: 'percent',
          discount_value: '10',
          min_order_amount: '499',
          max_discount: '',
          usage_limit: '',
        });
        await onRefresh();
      }
    } finally {
      setSavingCoupon(false);
    }
  };

  const toggleCoupon = async (c: Coupon) => {
    if (!token) return;
    const res = await fetch('/api/coupons', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: c.id, is_active: !c.is_active }),
    });
    if (res.ok) {
      onToast(`${c.code} ${!c.is_active ? 'activated' : 'paused'}`, 'info');
      await onRefresh();
    }
  };

  const deleteCoupon = async (c: Coupon) => {
    if (!token) return;
    if (!window.confirm(`Delete promo code ${c.code}?`)) return;
    const res = await fetch(`/api/coupons?id=${encodeURIComponent(c.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Promo code deleted');
      await onRefresh();
    }
  };

  const toggleReview = async (r: Review) => {
    if (!token) return;
    const res = await fetch('/api/reviews', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: r.id, is_approved: !r.is_approved }),
    });
    if (res.ok) {
      onToast(r.is_approved ? 'Review hidden' : 'Review approved', 'info');
      await onRefresh();
    }
  };

  const deleteReview = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/reviews?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Review deleted');
      await onRefresh();
    }
  };

  const updateUser = async (u: UserProfile, updates: { is_admin?: boolean; is_active?: boolean }) => {
    if (!token) return;
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: u.id, ...updates }),
    });
    const json = await res.json();
    if (!res.ok) {
      onToast(json.error || 'Could not update user', 'error');
    } else {
      onToast(`Updated permissions for ${u.email}`);
      await onRefresh();
    }
  };

  const exportSubscribers = () => {
    const csv = [
      'Email,Status,Subscribed At',
      ...subscribers.map((s) => `${safeCsv(s.email)},${safeCsv(s.status)},${safeCsv(s.created_at)}`),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veloura-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'users') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-3xl text-primary">Customers &amp; Access Control</h2>
            <p className="text-sm text-secondary">
              Inspect client lifetime spend, manage administrator privileges, and suspend compromised accounts.
            </p>
          </div>
          <input
            type="text"
            placeholder="Filter by name or email..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm w-full sm:w-64 focus:outline-none focus:border-gold"
          />
        </div>

        <div className="space-y-3">
          {filteredUsers.map((u) => {
            const stats = customerStats.get(u.id) || { count: 0, spent: 0 };
            const isSelf = u.id === currentUserId;
            return (
              <div
                key={u.id}
                className="bg-white border border-blush/30 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-primary">{u.name || 'Unnamed User'}</p>
                    {u.is_admin && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-gold/15 text-gold font-semibold">
                        Admin
                      </span>
                    )}
                    {u.is_active === false && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-red-50 text-red-600 font-semibold">
                        Suspended
                      </span>
                    )}
                    {isSelf && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-ivory border border-blush/40 text-secondary">
                        You
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-secondary mt-0.5">
                    {u.email} {u.phone ? `• ${u.phone}` : ''}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    {stats.count} orders • Lifetime Spend: ₹{stats.spent.toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isSelf}
                    onClick={() => updateUser(u, { is_admin: !u.is_admin })}
                  >
                    {u.is_admin ? (
                      <>
                        <ShieldOff className="w-3.5 h-3.5" /> Revoke Admin
                      </>
                    ) : (
                      <>
                        <Shield className="w-3.5 h-3.5" /> Make Admin
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant={u.is_active === false ? 'primary' : 'danger'}
                    disabled={isSelf}
                    onClick={() => updateUser(u, { is_active: u.is_active === false })}
                  >
                    {u.is_active === false ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Activate
                      </>
                    ) : (
                      <>
                        <UserX className="w-3.5 h-3.5" /> Suspend
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Coupons */}
      <div className="space-y-5">
        <div>
          <h2 className="font-heading text-3xl text-primary">Promotions, Reviews &amp; Subscribers</h2>
          <p className="text-sm text-secondary">Manage promo codes, moderate client reviews, and export email leads.</p>
        </div>

        <form
          onSubmit={handleCreateCoupon}
          className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm space-y-4"
        >
          <h3 className="font-heading text-xl text-primary">Create Promo Code</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Code"
              placeholder="FESTIVE15"
              required
              value={couponForm.code}
              onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
            />
            <div>
              <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5 font-medium">
                Type
              </label>
              <select
                value={couponForm.discount_type}
                onChange={(e) =>
                  setCouponForm({ ...couponForm, discount_type: e.target.value as 'percent' | 'fixed' })
                }
                className="w-full bg-white border border-gray-200 rounded-[12px] px-4 py-3 text-sm focus:outline-none focus:border-gold"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Flat Amount (₹)</option>
              </select>
            </div>
            <Input
              label="Value"
              type="number"
              required
              min={1}
              value={couponForm.discount_value}
              onChange={(e) => setCouponForm({ ...couponForm, discount_value: e.target.value })}
            />
            <Input
              label="Min Order (₹)"
              type="number"
              min={0}
              value={couponForm.min_order_amount}
              onChange={(e) => setCouponForm({ ...couponForm, min_order_amount: e.target.value })}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-4 items-end">
            <Input
              label="Description"
              placeholder="15% off festive jewellery edit"
              value={couponForm.description}
              onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })}
            />
            <Button type="submit" disabled={savingCoupon} className="whitespace-nowrap">
              <Plus className="w-4 h-4" /> Create Code
            </Button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-blush/30 rounded-2xl p-5 shadow-sm flex justify-between items-center gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-heading text-lg font-bold text-primary">{c.code}</span>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                      c.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {c.is_active ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-secondary mt-1">
                  {c.discount_type === 'percent' ? `${c.discount_value}% off` : `₹${c.discount_value} off`} • Min ₹
                  {c.min_order_amount} • Used {c.used_count}
                  {c.usage_limit ? `/${c.usage_limit}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => toggleCoupon(c)}>
                  {c.is_active ? 'Pause' : 'Enable'}
                </Button>
                <Button size="sm" variant="danger" onClick={() => deleteCoupon(c)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reviews Moderation */}
      <div className="space-y-4">
        <h3 className="font-heading text-2xl text-primary">Product Reviews ({reviews.length})</h3>
        {reviews.length === 0 ? (
          <p className="text-sm text-secondary">No customer reviews submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-blush/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-medium text-primary">
                    {r.author_name} <span className="text-gold ml-2">{'★'.repeat(r.rating)}</span>
                  </p>
                  <p className="text-sm text-secondary mt-1">{r.comment}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => toggleReview(r)}>
                    <Check className="w-3.5 h-3.5" /> {r.is_approved ? 'Hide' : 'Approve'}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => deleteReview(r.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Newsletter Subscribers */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-heading text-2xl text-primary">Newsletter Subscribers ({subscribers.length})</h3>
          <Button size="sm" variant="secondary" onClick={exportSubscribers}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
        </div>
        <div className="bg-white border border-blush/30 rounded-2xl divide-y divide-blush/20">
          {subscribers.length === 0 ? (
            <p className="p-6 text-sm text-secondary">No newsletter subscribers yet.</p>
          ) : (
            subscribers.map((s) => (
              <div key={s.id} className="px-5 py-3 flex justify-between items-center text-sm">
                <span className="text-primary font-medium">{s.email}</span>
                <span className="text-xs text-secondary">{new Date(s.created_at).toLocaleDateString()}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
