'use client';
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { CheckCircle2, Eye, Printer, Search, Trash2, X, XCircle } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import type { Order, OrderStatus, PaymentStatus } from '@/lib/types';

type OrderWithSignedUrl = Order & { payment_proof_signed_url?: string | null };

interface AdminOrdersProps {
  orders: OrderWithSignedUrl[];
  token: string | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  defaultFilter?: string;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending Verification',
  'Verified',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Unpaid',
  'Pending Review',
  'Verified',
  'Rejected',
  'Refunded',
];

export default function AdminOrders({
  orders,
  token,
  onRefresh,
  onToast,
  defaultFilter = 'All',
}: AdminOrdersProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(defaultFilter);
  const [selectedOrder, setSelectedOrder] = useState<OrderWithSignedUrl | null>(null);
  const [trackingDraft, setTrackingDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<OrderStatus>('Pending Verification');
  const [paymentDraft, setPaymentDraft] = useState<PaymentStatus>('Unpaid');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedOrder(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'Payment Queue') {
        if (o.payment_status !== 'Pending Review' && o.status !== 'Pending Verification') return false;
      } else if (statusFilter !== 'All' && o.status !== statusFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${o.order_number || ''} ${o.id} ${o.shipping_details?.name || ''} ${o.shipping_details?.phone || ''} ${o.customer_email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const openInspector = (order: OrderWithSignedUrl) => {
    setSelectedOrder(order);
    setTrackingDraft(order.tracking_number || '');
    setNotesDraft(order.admin_notes || '');
    setStatusDraft(order.status);
    setPaymentDraft(order.payment_status);
  };

  const patchOrder = async (
    id: string,
    updates: Partial<{
      status: OrderStatus;
      payment_status: PaymentStatus;
      tracking_number: string | null;
      admin_notes: string | null;
    }>
  ) => {
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, ...updates }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || 'Failed to update order', 'error');
      } else {
        onToast('Order updated securely');
        await onRefresh();
        if (selectedOrder?.id === id) {
          setSelectedOrder((prev) => (prev ? { ...prev, ...json } : null));
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const deleteOrder = async (id: string) => {
    if (!token) return;
    if (!window.confirm('Permanently delete this order? This action is recorded in the audit log.')) return;
    const res = await fetch(`/api/orders?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const json = await res.json();
      onToast(json.error || 'Could not delete order', 'error');
    } else {
      onToast('Order deleted');
      setSelectedOrder(null);
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-3xl text-primary">Orders &amp; Payment Verification</h2>
          <p className="text-sm text-secondary">Inspect shipping addresses, verify UPI screenshots, and manage dispatch.</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-secondary absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search order #, name, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-gold"
          />
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {['All', 'Payment Queue', ...ORDER_STATUSES].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === tab
                ? 'bg-gold text-white'
                : 'bg-white border border-blush/30 text-secondary hover:text-primary'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Orders List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-blush/30 p-10 text-center text-secondary">
          No orders match the current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => (
            <div
              key={o.id}
              className="bg-white border border-blush/30 rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-heading text-lg font-semibold text-primary">
                    {o.order_number || `#${o.id.slice(0, 8)}`}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-lavender/40 text-primary">
                    {o.status}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      o.payment_status === 'Verified'
                        ? 'bg-emerald-50 text-emerald-700'
                        : o.payment_status === 'Rejected'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    Pay: {o.payment_status}
                  </span>
                  {o.payment_proof_url && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-gold/15 text-gold font-medium">
                      Proof Attached
                    </span>
                  )}
                </div>
                <p className="text-xs text-secondary">
                  {new Date(o.created_at).toLocaleString()} •{' '}
                  <strong className="text-primary">{o.shipping_details?.name || 'Guest'}</strong>{' '}
                  {o.shipping_details?.phone ? `(${o.shipping_details.phone})` : ''}
                </p>
                <p className="text-xs text-secondary">
                  {(o.items || []).map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="font-heading text-xl text-gold font-semibold mr-2">
                  ₹{Number(o.total).toLocaleString()}
                </span>

                {o.payment_status !== 'Verified' && (
                  <Button
                    size="sm"
                    onClick={() =>
                      patchOrder(o.id, { status: 'Verified', payment_status: 'Verified' })
                    }
                    disabled={saving}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verify Payment
                  </Button>
                )}

                <Button size="sm" variant="secondary" onClick={() => openInspector(o)}>
                  <Eye className="w-3.5 h-3.5" /> Inspect
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Order Inspector Modal */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-inspector-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-blush/30 space-y-6">
            <div className="flex justify-between items-start border-b border-blush/20 pb-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-secondary">Order Inspector</p>
                <h3 id="order-inspector-title" className="font-heading text-2xl text-primary">
                  {selectedOrder.order_number || selectedOrder.id}
                </h3>
                <p className="text-xs text-secondary">{new Date(selectedOrder.created_at).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label="Print packing slip"
                  className="p-2 rounded-xl border border-gray-200 text-secondary hover:text-primary cursor-pointer"
                  title="Print Packing Slip"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Close order inspector"
                  className="p-2 rounded-xl border border-gray-200 text-secondary hover:text-primary cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Shipping & Customer */}
              <div className="bg-ivory p-5 rounded-2xl border border-blush/30 space-y-2 text-sm">
                <p className="text-xs uppercase tracking-wider text-secondary font-semibold">Shipping Destination</p>
                <p className="font-semibold text-primary">{selectedOrder.shipping_details?.name || 'N/A'}</p>
                <p className="text-secondary">{selectedOrder.shipping_details?.phone || 'N/A'}</p>
                {selectedOrder.customer_email && <p className="text-secondary">{selectedOrder.customer_email}</p>}
                <p className="text-secondary">
                  {selectedOrder.shipping_details?.address}, {selectedOrder.shipping_details?.city} –{' '}
                  {selectedOrder.shipping_details?.pincode}
                </p>
              </div>

              {/* Payment Proof */}
              <div className="bg-ivory p-5 rounded-2xl border border-blush/30 space-y-3 text-sm">
                <p className="text-xs uppercase tracking-wider text-secondary font-semibold">UPI Payment Proof</p>
                {selectedOrder.payment_proof_signed_url ? (
                  <div className="space-y-3">
                    <div className="relative h-44 w-full rounded-xl overflow-hidden bg-white border border-blush/30">
                      <Image
                        src={selectedOrder.payment_proof_signed_url}
                        alt="Payment proof"
                        fill
                        className="object-contain"
                        unoptimized
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setPaymentDraft('Verified');
                          setStatusDraft('Verified');
                          patchOrder(selectedOrder.id, { status: 'Verified', payment_status: 'Verified' });
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        className="flex-1"
                        onClick={() => {
                          setPaymentDraft('Rejected');
                          patchOrder(selectedOrder.id, { payment_status: 'Rejected' });
                        }}
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-secondary text-xs">
                    {selectedOrder.payment_proof_url
                      ? `Stored ref: ${selectedOrder.payment_proof_url}`
                      : 'No screenshot uploaded by customer.'}
                  </p>
                )}
              </div>
            </div>

            {/* Items */}
            <div className="border border-blush/25 rounded-2xl p-5 space-y-2 text-sm">
              <p className="text-xs uppercase tracking-wider text-secondary font-semibold mb-2">Line Items</p>
              {(selectedOrder.items || []).map((item, idx) => (
                <div key={idx} className="flex justify-between py-1.5 border-b border-blush/15">
                  <span>{item.quantity} × {item.name}</span>
                  <span className="font-medium">₹{(Number(item.price) * Number(item.quantity)).toLocaleString()}</span>
                </div>
              ))}
              {selectedOrder.discount_amount ? (
                <div className="flex justify-between text-emerald-700 pt-1">
                  <span>Discount ({selectedOrder.coupon_code})</span>
                  <span>-₹{Number(selectedOrder.discount_amount).toLocaleString()}</span>
                </div>
              ) : null}
              <div className="flex justify-between font-heading text-xl text-primary pt-2">
                <span>Order Total</span>
                <span className="text-gold">₹{Number(selectedOrder.total).toLocaleString()}</span>
              </div>
            </div>

            {/* Editable Fulfillment Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5">Order Status</label>
                <select
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value as OrderStatus)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-gold"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5">Payment Status</label>
                <select
                  value={paymentDraft}
                  onChange={(e) => setPaymentDraft(e.target.value as PaymentStatus)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-gold"
                >
                  {PAYMENT_STATUSES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <Input
                label="Tracking Number"
                placeholder="e.g. BLUEDART-9842102"
                value={trackingDraft}
                onChange={(e) => setTrackingDraft(e.target.value)}
              />
              <Input
                label="Internal Admin Notes"
                placeholder="Verification reference, courier note..."
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-blush/20">
              <Button size="sm" variant="danger" onClick={() => deleteOrder(selectedOrder.id)}>
                <Trash2 className="w-4 h-4" /> Delete Order
              </Button>
              <div className="flex gap-3">
                <Button size="sm" variant="secondary" onClick={() => setSelectedOrder(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    patchOrder(selectedOrder.id, {
                      status: statusDraft,
                      payment_status: paymentDraft,
                      tracking_number: trackingDraft.trim() || null,
                      admin_notes: notesDraft.trim() || null,
                    })
                  }
                >
                  {saving ? 'Saving...' : 'Save Order Changes'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
