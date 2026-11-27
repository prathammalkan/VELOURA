import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
  orderAdminUpdateSchema,
  orderCreateSchema,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
  requireAuthenticatedUser,
} from '@/lib/supabase/server';
import { sendOrderConfirmationEmail } from '@/lib/email';
import { z } from 'zod';

export async function GET(req: Request) {
  const limit = checkRateLimit(`orders-get:${getClientIp(req)}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    let query = auth.supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (!auth.profile?.is_admin) {
      query = query.eq('user_id', auth.user.id);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(data || []);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load orders';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = checkRateLimit(`orders-post:${getClientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a minute and retry.' },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = orderCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid checkout payload' },
        { status: 400 }
      );
    }

    const { supabase, bearerToken } = await createSupabaseForRequest(req);
    const { data: userData } = bearerToken
      ? await supabase.auth.getUser(bearerToken)
      : await supabase.auth.getUser();
    const user = userData?.user || null;

    const { items, shipping, coupon_code, payment_proof_url, customer_email } = parsed.data;
    const emailToSave = customer_email || shipping.email || user?.email || null;

    // Prefer atomic DB RPC that locks product rows, recalculates prices & coupons, and decrements stock
    const { data: rpcRows, error: rpcError } = await supabase.rpc('create_secure_order', {
      p_user_id: user?.id ?? null,
      p_items: items,
      p_shipping: shipping,
      p_coupon_code: coupon_code || null,
      p_payment_proof_url: payment_proof_url || null,
      p_customer_email: emailToSave,
    });

    if (!rpcError && Array.isArray(rpcRows) && rpcRows.length > 0) {
      const created = rpcRows[0] as { order_id: string; order_number: string; total_amount: number };
      if (emailToSave) {
        await sendOrderConfirmationEmail(emailToSave, created.order_number || created.order_id, created.total_amount);
      }
      return NextResponse.json(
        {
          success: true,
          order: {
            id: created.order_id,
            order_number: created.order_number,
            total: created.total_amount,
            status: 'Pending Verification',
          },
        },
        { status: 201 }
      );
    }

    // Safe server-verified fallback if migration 01 RPC is not yet applied on the DB
    const productIds = items.map((i) => i.id);
    const { data: dbProducts, error: prodErr } = await supabase
      .from('products')
      .select('id, name, price, image, stock, is_active')
      .in('id', productIds);

    if (prodErr || !dbProducts || dbProducts.length === 0) {
      return NextResponse.json(
        { error: rpcError?.message || 'Unable to verify product catalog for checkout.' },
        { status: 400 }
      );
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    let subtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const p = productMap.get(item.id);
      if (!p || p.is_active === false) {
        return NextResponse.json({ error: `Product unavailable: ${item.id}` }, { status: 400 });
      }
      if (typeof p.stock === 'number' && p.stock < item.quantity) {
        return NextResponse.json({ error: `Insufficient stock for ${p.name}` }, { status: 400 });
      }
      subtotal += Number(p.price) * item.quantity;
      verifiedItems.push({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        quantity: item.quantity,
        image: p.image || '',
      });
    }

    let discount = 0;
    let appliedCoupon: string | null = null;
    if (coupon_code) {
      const { data: coupon } = await supabase
        .from('coupons')
        .select('*')
        .ilike('code', coupon_code.trim())
        .eq('is_active', true)
        .single();
      if (coupon && subtotal >= Number(coupon.min_order_amount || 0)) {
        if (!coupon.expires_at || new Date(coupon.expires_at) > new Date()) {
          if (!coupon.usage_limit || coupon.used_count < coupon.usage_limit) {
            appliedCoupon = coupon.code;
            discount =
              coupon.discount_type === 'percent'
                ? Math.round((subtotal * Number(coupon.discount_value)) / 100)
                : Math.min(subtotal, Number(coupon.discount_value));
            if (coupon.max_discount) {
              discount = Math.min(discount, Number(coupon.max_discount));
            }
          }
        }
      }
    }

    const { data: settingsRow } = await supabase
      .from('store_settings')
      .select('free_shipping_threshold, shipping_fee')
      .eq('id', 1)
      .single();

    const freeThreshold = Number(settingsRow?.free_shipping_threshold ?? 999);
    const baseShipping = Number(settingsRow?.shipping_fee ?? 79);
    const shippingFee = subtotal - discount >= freeThreshold ? 0 : baseShipping;
    const total = Math.max(0, subtotal - discount + shippingFee);
    const orderNumber = `VLR-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto
      .randomUUID()
      .slice(0, 5)
      .toUpperCase()}`;

    const { data: inserted, error: insertError } = await supabase
      .from('orders')
      .insert({
        user_id: user?.id ?? null,
        order_number: orderNumber,
        status: 'Pending Verification',
        total,
        subtotal,
        discount_amount: discount,
        shipping_fee: shippingFee,
        coupon_code: appliedCoupon,
        payment_status: payment_proof_url ? 'Pending Review' : 'Unpaid',
        payment_proof_url: payment_proof_url || null,
        items: verifiedItems,
        shipping_details: shipping,
        customer_email: emailToSave,
      })
      .select()
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { error: insertError?.message || 'Could not save order' },
        { status: 400 }
      );
    }

    if (emailToSave) {
      await sendOrderConfirmationEmail(emailToSave, inserted.order_number || inserted.id, total);
    }

    return NextResponse.json({ success: true, order: inserted }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Checkout failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = orderAdminUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid order update payload' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    const { data, error } = await auth.supabase
      .from('orders')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_ORDER', 'order', id, updates);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update order';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(req.url);
    const idCheck = z.string().uuid('Invalid order ID').safeParse(searchParams.get('id'));
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Valid order ID is required' }, { status: 400 });
    }

    const { error } = await auth.supabase.from('orders').delete().eq('id', idCheck.data);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'DELETE_ORDER', 'order', idCheck.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete order';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
