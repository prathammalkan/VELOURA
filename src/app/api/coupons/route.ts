import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  couponSchema,
  getClientIp,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
} from '@/lib/supabase/server';
import { z } from 'zod';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from('coupons')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data || []);
}

// Public coupon validation endpoint (server-computed discount, rate-limited)
export async function POST(req: Request) {
  const limit = checkRateLimit(`coupon-check:${getClientIp(req)}`, 25, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many coupon attempts' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const schema = z.object({
      code: z.string().trim().min(2).max(32),
      subtotal: z.coerce.number().finite().nonnegative(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon request' }, { status: 400 });
    }

    const { supabase } = await createSupabaseForRequest(req);
    const { data: coupon, error } = await supabase
      .from('coupons')
      .select('*')
      .ilike('code', parsed.data.code)
      .eq('is_active', true)
      .single();

    if (error || !coupon) {
      // Built-in fallback for VELOURA10 when offline/unmigrated
      if (parsed.data.code.toUpperCase() === 'VELOURA10' && parsed.data.subtotal >= 499) {
        const discount = Math.round(parsed.data.subtotal * 0.1);
        return NextResponse.json({
          valid: true,
          code: 'VELOURA10',
          discount,
          description: '10% Welcome Privilege applied',
        });
      }
      return NextResponse.json({ error: 'Invalid or expired promo code' }, { status: 404 });
    }

    if (coupon.expires_at && new Date(coupon.expires_at) <= new Date()) {
      return NextResponse.json({ error: 'This promo code has expired' }, { status: 400 });
    }
    if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
      return NextResponse.json({ error: 'Promo code usage limit reached' }, { status: 400 });
    }
    if (parsed.data.subtotal < Number(coupon.min_order_amount || 0)) {
      return NextResponse.json(
        { error: `Minimum order of ₹${coupon.min_order_amount} required for ${coupon.code}` },
        { status: 400 }
      );
    }

    let discount =
      coupon.discount_type === 'percent'
        ? Math.round((parsed.data.subtotal * Number(coupon.discount_value)) / 100)
        : Math.min(parsed.data.subtotal, Number(coupon.discount_value));
    if (coupon.max_discount) {
      discount = Math.min(discount, Number(coupon.max_discount));
    }

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discount,
      description: coupon.description || `${coupon.code} applied`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Coupon check failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = couponSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid coupon data' },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from('coupons')
      .insert(parsed.data)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'CREATE_COUPON', 'coupon', data.id, {
      code: data.code,
    });
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create coupon';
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
    const patchSchema = couponSchema.partial().extend({ id: z.string().uuid() });
    const parsed = patchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid coupon update' }, { status: 400 });
    }

    const { id, ...updates } = parsed.data;
    const { data, error } = await auth.supabase
      .from('coupons')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_COUPON', 'coupon', id, updates);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update coupon';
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

  const { searchParams } = new URL(req.url);
  const idCheck = z.string().uuid().safeParse(searchParams.get('id'));
  if (!idCheck.success) {
    return NextResponse.json({ error: 'Valid coupon ID required' }, { status: 400 });
  }

  const { error } = await auth.supabase.from('coupons').delete().eq('id', idCheck.data);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_COUPON', 'coupon', idCheck.data);
  return NextResponse.json({ success: true });
}
