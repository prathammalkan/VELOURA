import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { requireAdmin } from '@/lib/supabase/server';

export async function GET(req: Request) {
  const limit = checkRateLimit(`admin-overview:${getClientIp(req)}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const [
      ordersRes,
      productsRes,
      categoriesRes,
      couponsRes,
      usersRes,
      reviewsRes,
      subscribersRes,
      settingsRes,
      auditRes,
    ] = await Promise.all([
      auth.supabase.from('orders').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('products').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('categories').select('*').order('display_order', { ascending: true }),
      auth.supabase.from('coupons').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('users').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('reviews').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }),
      auth.supabase.from('store_settings').select('*').eq('id', 1).single(),
      auth.supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    // Generate short-lived signed URLs for private payment proofs
    const orders = await Promise.all(
      (ordersRes.data || []).map(async (order) => {
        if (order.payment_proof_url && !String(order.payment_proof_url).startsWith('http')) {
          const { data: signed } = await auth.supabase.storage
            .from('payment-proofs')
            .createSignedUrl(order.payment_proof_url, 60 * 30);
          return {
            ...order,
            payment_proof_signed_url: signed?.signedUrl || null,
          };
        }
        return order;
      })
    );

    return NextResponse.json({
      orders,
      products: productsRes.data || [],
      categories: categoriesRes.data || [],
      coupons: couponsRes.data || [],
      users: usersRes.data || [],
      reviews: reviewsRes.data || [],
      subscribers: subscribersRes.data || [],
      settings: settingsRes.data || null,
      auditLogs: auditRes.data || [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load admin overview';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
