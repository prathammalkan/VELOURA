'use client';
import { useState } from 'react';
import { CheckCircle2, PackageSearch, Truck } from 'lucide-react';
import Section from '@/components/ui/Section';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';

interface TrackedOrder {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total: number;
  tracking_number?: string | null;
  items: Array<{ name: string; quantity: number; price: number }>;
  created_at: string;
}

const STAGES = ['Pending Verification', 'Verified', 'Shipped', 'Delivered'];

export default function TrackOrderPage() {
  const [orderRef, setOrderRef] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackedOrder | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderRef: orderRef.trim(), contact: contact.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Order not found');
      } else {
        setResult(json);
      }
    } catch {
      setError('Unable to check order status right now.');
    } finally {
      setLoading(false);
    }
  };

  const activeStageIdx = result ? STAGES.indexOf(result.status) : -1;

  return (
    <Section
      title="Track Your Order"
      subtitle="Enter your order reference and the phone number or email used at checkout."
    >
      <div className="max-w-xl mx-auto bg-white p-8 rounded-3xl border border-blush/30 shadow-sm mb-10">
        <form onSubmit={handleTrack} className="space-y-4">
          <Input
            label="Order Number or ID"
            placeholder="e.g. VLR-261127-A1B2C"
            value={orderRef}
            onChange={(e) => setOrderRef(e.target.value)}
            required
          />
          <Input
            label="Phone Number or Email"
            placeholder="Phone or email used during checkout"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
          />
          {error && (
            <p className="text-red-600 text-sm bg-red-50 border border-red-100 p-3 rounded-xl">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            <PackageSearch className="w-4 h-4" />
            {loading ? 'Searching...' : 'Track Order'}
          </Button>
        </form>
      </div>

      {result && (
        <div className="max-w-2xl mx-auto bg-white p-8 rounded-3xl border border-blush/30 shadow-sm space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4 border-b border-blush/20 pb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-secondary">Order Reference</p>
              <h3 className="font-heading text-2xl text-primary">{result.order_number}</h3>
            </div>
            <div className="text-right">
              <span className="inline-block px-3.5 py-1 rounded-full bg-gold/15 text-gold text-xs font-semibold">
                {result.status}
              </span>
              <p className="text-xs text-secondary mt-1">
                Payment: {result.payment_status}
              </p>
            </div>
          </div>

          {/* 4-step visual timeline */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STAGES.map((stage, idx) => {
              const reached = activeStageIdx >= idx || (result.status === 'Processing' && idx <= 1);
              return (
                <div
                  key={stage}
                  className={`p-3 rounded-xl border text-center ${
                    reached
                      ? 'bg-ivory border-gold/50 text-primary'
                      : 'bg-gray-50 border-gray-100 text-secondary/60'
                  }`}
                >
                  <CheckCircle2
                    className={`w-5 h-5 mx-auto mb-1.5 ${reached ? 'text-gold' : 'text-gray-300'}`}
                  />
                  <p className="text-xs font-medium">{stage}</p>
                </div>
              );
            })}
          </div>

          {result.tracking_number && (
            <div className="bg-ivory p-4 rounded-xl border border-blush/30 flex items-center gap-3 text-sm">
              <Truck className="w-5 h-5 text-gold flex-shrink-0" />
              <span>
                Courier Tracking Number: <strong>{result.tracking_number}</strong>
              </span>
            </div>
          )}

          <div className="border-t border-blush/20 pt-4 space-y-2 text-sm">
            {(result.items || []).map((item, i) => (
              <div key={i} className="flex justify-between text-secondary">
                <span>{item.quantity} × {item.name}</span>
                <span className="text-primary">₹{(item.price * item.quantity).toLocaleString()}</span>
              </div>
            ))}
            <div className="flex justify-between font-heading text-xl text-primary pt-2 border-t border-blush/20">
              <span>Total Paid</span>
              <span className="text-gold">₹{Number(result.total).toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
