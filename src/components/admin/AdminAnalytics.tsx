'use client';
import { AlertTriangle, DollarSign, Download, Package, ShoppingBag, Users } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { Order, Product, UserProfile } from '@/lib/types';

interface AdminAnalyticsProps {
  orders: Order[];
  products: Product[];
  users: UserProfile[];
  onNavigateTab: (tab: string) => void;
}

function safeCsv(v: unknown): string {
  const s = String(v ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function AdminAnalytics({
  orders,
  products,
  users,
  onNavigateTab,
}: AdminAnalyticsProps) {
  const validOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const avgOrderValue = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
  const pendingVerification = orders.filter(
    (o) => o.status === 'Pending Verification' || o.payment_status === 'Pending Review'
  ).length;
  const lowStockProducts = products.filter(
    (p) => p.stock <= (p.low_stock_threshold ?? 5)
  );

  // Build last 7 days revenue bars
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const rev = validOrders
      .filter((o) => String(o.created_at).slice(0, 10) === key)
      .reduce((acc, o) => acc + Number(o.total || 0), 0);
    return { key, label, rev };
  });
  const maxDayRev = Math.max(1, ...last7Days.map((d) => d.rev));

  // Status breakdown
  const statusCounts = orders.reduce<Record<string, number>>((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  // Top selling products
  const productSales = new Map<string, { name: string; qty: number; rev: number }>();
  validOrders.forEach((o) => {
    (o.items || []).forEach((item) => {
      const prev = productSales.get(item.name) || { name: item.name, qty: 0, rev: 0 };
      prev.qty += Number(item.quantity || 0);
      prev.rev += Number(item.price || 0) * Number(item.quantity || 0);
      productSales.set(item.name, prev);
    });
  });
  const topProducts = Array.from(productSales.values())
    .sort((a, b) => b.rev - a.rev)
    .slice(0, 5);

  const exportOrdersCsv = () => {
    const headers = ['Order Number', 'Date', 'Customer', 'Phone', 'Status', 'Payment', 'Total', 'Tracking'];
    const rows = orders.map((o) => [
      safeCsv(o.order_number || o.id),
      safeCsv(o.created_at),
      safeCsv(o.shipping_details?.name || o.customer_email || 'Guest'),
      safeCsv(o.shipping_details?.phone || ''),
      safeCsv(o.status),
      safeCsv(o.payment_status),
      safeCsv(o.total),
      safeCsv(o.tracking_number || ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veloura-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="font-heading text-3xl text-primary">Executive Overview</h2>
          <p className="text-sm text-secondary">Real-time commerce metrics, fulfillment health, and inventory status.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportOrdersCsv}>
          <Download className="w-4 h-4" /> Export Orders CSV
        </Button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider text-secondary">Net Revenue</span>
            <DollarSign className="w-5 h-5 text-gold" />
          </div>
          <p className="text-3xl font-heading text-primary">₹{totalRevenue.toLocaleString()}</p>
          <p className="text-xs text-secondary mt-1">Avg Order Value: ₹{avgOrderValue.toLocaleString()}</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="text-left bg-white p-6 rounded-2xl border border-blush/30 shadow-sm hover:border-gold transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider text-secondary">Needs Verification</span>
            <ShoppingBag className="w-5 h-5 text-gold" />
          </div>
          <p className="text-3xl font-heading text-primary">{pendingVerification}</p>
          <p className="text-xs text-secondary mt-1">Out of {orders.length} total orders</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('products')}
          className="text-left bg-white p-6 rounded-2xl border border-blush/30 shadow-sm hover:border-gold transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider text-secondary">Catalog &amp; Alerts</span>
            <Package className="w-5 h-5 text-gold" />
          </div>
          <p className="text-3xl font-heading text-primary">{products.length}</p>
          <p className={`text-xs mt-1 ${lowStockProducts.length > 0 ? 'text-amber-600 font-medium' : 'text-secondary'}`}>
            {lowStockProducts.length} low / out-of-stock SKUs
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="text-left bg-white p-6 rounded-2xl border border-blush/30 shadow-sm hover:border-gold transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider text-secondary">Registered Clients</span>
            <Users className="w-5 h-5 text-gold" />
          </div>
          <p className="text-3xl font-heading text-primary">{users.length}</p>
          <p className="text-xs text-secondary mt-1">
            {users.filter((u) => u.is_admin).length} administrators
          </p>
        </button>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-day Bar Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
          <h3 className="font-heading text-xl text-primary mb-6">7-Day Revenue Pulse</h3>
          <div className="flex items-end gap-3 h-48 pt-4">
            {last7Days.map((day) => {
              const pct = Math.max(8, Math.round((day.rev / maxDayRev) * 100));
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] text-secondary font-medium">
                    {day.rev > 0 ? `₹${day.rev.toLocaleString()}` : ''}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-gold to-blossom/80 transition-all"
                    style={{ height: `${day.rev > 0 ? pct : 6}%`, opacity: day.rev > 0 ? 1 : 0.25 }}
                  />
                  <span className="text-xs text-secondary">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Order Status Breakdown */}
        <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
          <h3 className="font-heading text-xl text-primary mb-5">Fulfillment Funnel</h3>
          {orders.length === 0 ? (
            <p className="text-sm text-secondary">No order data recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {Object.entries(statusCounts).map(([status, count]) => {
                const pct = Math.round((count / orders.length) * 100);
                return (
                  <div key={status}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-primary">{status}</span>
                      <span className="text-secondary">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-ivory rounded-full overflow-hidden">
                      <div className="h-full bg-gold rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Low Stock + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
          <h3 className="font-heading text-xl text-primary mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" /> Low Stock Watchlist
          </h3>
          {lowStockProducts.length === 0 ? (
            <p className="text-sm text-emerald-700">All catalog SKUs are comfortably stocked.</p>
          ) : (
            <div className="divide-y divide-blush/20">
              {lowStockProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-3 flex justify-between items-center text-sm">
                  <div>
                    <p className="font-medium text-primary">{p.name}</p>
                    <p className="text-xs text-secondary">{p.category}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      p.stock <= 0 ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl border border-blush/30 shadow-sm">
          <h3 className="font-heading text-xl text-primary mb-4">Top Performing Pieces</h3>
          {topProducts.length === 0 ? (
            <p className="text-sm text-secondary">Sales rankings will populate as orders arrive.</p>
          ) : (
            <div className="divide-y divide-blush/20">
              {topProducts.map((tp, idx) => (
                <div key={tp.name} className="py-3 flex justify-between items-center text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-ivory text-gold text-xs font-semibold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-medium text-primary">{tp.name}</p>
                      <p className="text-xs text-secondary">{tp.qty} units sold</p>
                    </div>
                  </div>
                  <span className="font-semibold text-primary">₹{tp.rev.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
