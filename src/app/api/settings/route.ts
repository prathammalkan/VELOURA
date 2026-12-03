import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  sanitizeDbError,
  storeSettingsSchema,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
} from '@/lib/supabase/server';
import type { StoreSettings } from '@/lib/types';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 1,
  store_name: 'Veloura Luxury',
  announcement_text: 'Free Shipping on all orders above ₹999 | Use code VELOURA10 for 10% off',
  upi_id: process.env.STORE_UPI_ID || 'veloura@upi',
  whatsapp_number: process.env.STORE_WHATSAPP_NUMBER || '919000000000',
  support_email: process.env.STORE_SUPPORT_EMAIL || 'concierge@velouraluxury.com',
  support_phone: process.env.STORE_SUPPORT_PHONE || '+91 90000-00000',
  gpay_qr_url: '',
  free_shipping_threshold: 999,
  shipping_fee: 79,
  maintenance_mode: false,
};

export async function GET(req: Request) {
  try {
    const { supabase } = await createSupabaseForRequest(req);
    const { data, error } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .single();

    if (error || !data) {
      return NextResponse.json(DEFAULT_STORE_SETTINGS);
    }
    return NextResponse.json({ ...DEFAULT_STORE_SETTINGS, ...data });
  } catch {
    return NextResponse.json(DEFAULT_STORE_SETTINGS);
  }
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`admin-settings:${getClientIp(req)}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = storeSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid settings payload' },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from('store_settings')
      .upsert(
        { id: 1, ...parsed.data, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to update settings') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_STORE_SETTINGS', 'settings', '1', parsed.data);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to update settings') }, { status: 500 });
  }
}
