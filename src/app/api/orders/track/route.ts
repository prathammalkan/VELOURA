import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { createSupabaseForRequest } from '@/lib/supabase/server';
import { z } from 'zod';

const trackSchema = z.object({
  orderRef: z.string().trim().min(4).max(80),
  contact: z.string().trim().min(4).max(160),
});

export async function POST(req: Request) {
  const limit = checkRateLimit(`order-track:${getClientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many tracking requests. Please wait a minute.' }, { status: 429 });
  }

  try {
    const raw = await req.json();
    const parsed = trackSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Provide both Order ID/Number and Phone or Email.' }, { status: 400 });
    }

    const { supabase } = await createSupabaseForRequest(req);
    const { orderRef, contact } = parsed.data;
    const isUuid = z.string().uuid().safeParse(orderRef).success;

    const query = supabase
      .from('orders')
      .select('id, order_number, status, payment_status, total, items, tracking_number, shipping_details, customer_email, created_at')
      .limit(1);

    const { data, error } = isUuid
      ? await query.eq('id', orderRef).single()
      : await query.ilike('order_number', orderRef).single();

    if (error || !data) {
      return NextResponse.json({ error: 'Order not found or contact details do not match.' }, { status: 404 });
    }

    const normalizedContact = contact.toLowerCase().replace(/\s+/g, '');
    const orderPhone = String((data.shipping_details as { phone?: string } | null)?.phone || '')
      .toLowerCase()
      .replace(/\s+/g, '');
    const orderEmail = String(data.customer_email || (data.shipping_details as { email?: string } | null)?.email || '')
      .toLowerCase()
      .trim();

    if (
      (!orderPhone || orderPhone !== normalizedContact) &&
      (!orderEmail || orderEmail !== contact.toLowerCase().trim())
    ) {
      return NextResponse.json({ error: 'Order not found or contact details do not match.' }, { status: 404 });
    }

    // Return sanitized tracking summary (no admin notes or internal IDs)
    return NextResponse.json({
      id: data.id,
      order_number: data.order_number || data.id.slice(0, 8).toUpperCase(),
      status: data.status,
      payment_status: data.payment_status,
      total: data.total,
      tracking_number: data.tracking_number,
      items: data.items,
      created_at: data.created_at,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to track order right now.' }, { status: 500 });
  }
}
