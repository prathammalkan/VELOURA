import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  productCreateSchema,
  productUpdateSchema,
  sanitizeDbError,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
} from '@/lib/supabase/server';
import { z } from 'zod';

export async function GET(req: Request) {
  try {
    const { supabase } = await createSupabaseForRequest(req);
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const search = searchParams.get('search')?.trim();
    const includeInactive = searchParams.get('includeInactive') === 'true';

    let query = supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }
    if (category && category !== 'All') {
      query = query.eq('category', category);
    }
    if (search) {
      query = query.ilike('name', `%${search.replace(/[%_]/g, '')}%`);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to load products') }, { status: 500 });
    }
    return NextResponse.json(data || []);
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to load products') }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`admin-products:${getClientIp(req)}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = productCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid product payload' },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from('products')
      .insert(parsed.data)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to create product') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'CREATE_PRODUCT', 'product', data.id, {
      name: data.name,
      price: data.price,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to create product') }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`admin-products:${getClientIp(req)}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = productUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid product update payload' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    const { data, error } = await auth.supabase
      .from('products')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to update product') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_PRODUCT', 'product', id, updates);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to update product') }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`admin-products:${getClientIp(req)}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const idCheck = z.string().uuid('Invalid product ID').safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Valid product ID is required' }, { status: 400 });
    }

    const { error } = await auth.supabase.from('products').delete().eq('id', idCheck.data);
    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to delete product') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'DELETE_PRODUCT', 'product', idCheck.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to delete product') }, { status: 500 });
  }
}
