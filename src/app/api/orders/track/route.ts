import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  verifySameOrigin,
} from '@/lib/security';
import { tryCreateAdminClient } from '@/lib/supabase/server';
import { z } from 'zod';

const trackSchema = z.object({
  orderRef: z.string().trim().min(4).max(80),
  contact: z.string().trim().min(4).max(160),
});

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`order-track:${getClientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many tracking requests. Please wait a minute.' }, { status: 429 });
  }

  const adminClient = tryCreateAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      { error: 'Order tracking is temporarily unavailable.' },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = trackSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Provide both Order ID/Number and Phone or Email.' }, { status: 400 });
    }

    const { orderRef, contact } = parsed.data;
    const isUuid = z.string().uuid().safeParse(orderRef).success;

    const query = adminClient
      .from('orders')
      .select('id, order_number, status, payment_status, total, items, tracking_number, shipping_details, customer_email, created_at')
      .limit(1);

    const { data, error } = isUuid
      ? await query.eq('id', orderRef).single()
      : await query.ilike('order_number', orderRef).single();

    if (error || !data) {
      return NextResponse.json({ error: 'Order not found or contact details do not match.' }, { status: 404 });
    }

    const normalizedEmailInput = contact.toLowerCase().trim();
    const orderEmail = String(data.customer_email || (data.shipping_details as { email?: string } | null)?.email || '')
      .toLowerCase()
      .trim();

    const inputDigits = normalizeDigits(contact);
    const orderPhoneDigits = normalizeDigits(
      String((data.shipping_details as { phone?: string } | null)?.phone || '')
    );

    const emailMatches = Boolean(orderEmail && orderEmail === normalizedEmailInput);
    const phoneMatches = Boolean(
      orderPhoneDigits &&
        inputDigits.length >= 4 &&
        (orderPhoneDigits === inputDigits ||
          (inputDigits.length >= 10 && orderPhoneDigits.endsWith(inputDigits.slice(-10))) ||
          (orderPhoneDigits.length >= 4 && orderPhoneDigits.endsWith(inputDigits)))
    );

    if (!emailMatches && !phoneMatches) {
      return NextResponse.json({ error: 'Order not found or contact details do not match.' }, { status: 404 });
    }

    // Return strictly non-PII tracking summary (omit shipping_details, customer_email, admin_notes)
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
