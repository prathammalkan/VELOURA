'use client';
import { useState } from 'react';
import Image from 'next/image';
import { ShieldAlert, Save } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { uploadImage } from '@/lib/supabase/storage';
import type { AdminAuditLog, StoreSettings } from '@/lib/types';

interface AdminSettingsAndAuditProps {
  settings: StoreSettings;
  auditLogs: AdminAuditLog[];
  token: string | null;
  onRefresh: () => Promise<void>;
  onSettingsSaved: (next: StoreSettings) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export default function AdminSettingsAndAudit({
  settings,
  auditLogs,
  token,
  onRefresh,
  onSettingsSaved,
  onToast,
}: AdminSettingsAndAuditProps) {
  const [draft, setDraft] = useState<Partial<StoreSettings>>({});
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const form: StoreSettings = { ...settings, ...draft };
  const setForm = (next: StoreSettings) => setDraft(next);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      let qrUrl = form.gpay_qr_url;
      if (qrFile) {
        const up = await uploadImage(qrFile, 'store-asset', token);
        if (up.error) {
          onToast(up.error, 'error');
          return;
        }
        if (up.url) qrUrl = up.url;
      }

      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          store_name: form.store_name,
          announcement_text: form.announcement_text,
          upi_id: form.upi_id,
          whatsapp_number: form.whatsapp_number,
          support_email: form.support_email,
          support_phone: form.support_phone,
          gpay_qr_url: qrUrl,
          free_shipping_threshold: Number(form.free_shipping_threshold),
          shipping_fee: Number(form.shipping_fee),
          maintenance_mode: form.maintenance_mode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || 'Could not update store settings', 'error');
      } else {
        onSettingsSaved(json);
        setQrFile(null);
        onToast('Store settings saved & live');
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-heading text-3xl text-primary">Store Configuration &amp; Security Audit</h2>
        <p className="text-sm text-secondary">
          Control live storefront banners, UPI payment credentials, shipping rules, and inspect immutable admin logs.
        </p>
      </div>

      {/* Store Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white p-6 sm:p-8 rounded-2xl border border-blush/30 shadow-sm space-y-5"
      >
        <h3 className="font-heading text-xl text-primary border-b border-blush/20 pb-3">
          Live Storefront &amp; Payment Settings
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Brand / Store Name"
            value={form.store_name}
            onChange={(e) => setForm({ ...form, store_name: e.target.value })}
            required
          />
          <Input
            label="Official UPI ID"
            value={form.upi_id}
            onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
            required
          />
          <Input
            label="WhatsApp Concierge Number (digits with country code)"
            value={form.whatsapp_number}
            onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
            required
          />
          <Input
            label="Support Phone"
            value={form.support_phone}
            onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
            required
          />
          <Input
            label="Support Email"
            type="email"
            value={form.support_email}
            onChange={(e) => setForm({ ...form, support_email: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Free Shipping Over (₹)"
              type="number"
              min={0}
              value={form.free_shipping_threshold}
              onChange={(e) => setForm({ ...form, free_shipping_threshold: Number(e.target.value) })}
            />
            <Input
              label="Standard Shipping (₹)"
              type="number"
              min={0}
              value={form.shipping_fee}
              onChange={(e) => setForm({ ...form, shipping_fee: Number(e.target.value) })}
            />
          </div>
        </div>

        <Input
          label="Top Announcement Bar Text"
          value={form.announcement_text}
          onChange={(e) => setForm({ ...form, announcement_text: e.target.value })}
          required
        />

        <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center pt-2">
          {form.gpay_qr_url && (
            <div className="w-24 h-24 rounded-xl border border-blush/30 relative overflow-hidden bg-ivory flex-shrink-0">
              <Image src={form.gpay_qr_url} alt="Current QR" fill className="object-contain p-1" unoptimized />
            </div>
          )}
          <div className="flex-1 space-y-2 w-full">
            <Input
              label="GPay / UPI QR Image URL (or upload new QR)"
              value={form.gpay_qr_url}
              onChange={(e) => setForm({ ...form, gpay_qr_url: e.target.value })}
            />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setQrFile(e.target.files?.[0] || null)}
              className="text-xs text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-gold/15 file:text-primary"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-blush/20">
          <label className="flex items-center gap-2.5 text-sm text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(form.maintenance_mode)}
              onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })}
              className="accent-gold w-4 h-4 rounded"
            />
            <span>
              Maintenance Notice Mode <span className="text-xs text-secondary">(displays storefront maintenance banner)</span>
            </span>
          </label>
          <Button type="submit" disabled={saving}>
            <Save className="w-4 h-4" />
            {saving ? 'Saving Settings...' : 'Save & Publish Settings'}
          </Button>
        </div>
      </form>

      {/* Immutable Audit Logs */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-blush/30 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xl text-primary flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-gold" /> Security &amp; Admin Audit Trail
          </h3>
          <span className="text-xs text-secondary">Immutable • Append-only</span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-sm text-secondary">No administrative mutations logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blush/30 text-secondary uppercase">
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4">Administrator</th>
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blush/15">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 text-secondary whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-primary">{log.admin_email}</td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded-full bg-ivory border border-blush/40 text-primary font-medium">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-secondary">
                      {log.entity_type} ({log.entity_id?.slice(0, 8) || '-'})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
