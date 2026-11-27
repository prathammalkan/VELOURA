import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
  reviewSchema,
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
    const productId = searchParams.get('product_id');

    let query = supabase
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false });

    if (productId) {
      query = query.eq('product_id', productId);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json([], { status: 200 });
    }
    return NextResponse.json(data || []);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = checkRateLimit(`review:${getClientIp(req)}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many review submissions' }, { status: 429 });
  }

  try {
    const raw = await req.json();
    const parsed = reviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review' },
        { status: 400 }
      );
    }

    const { supabase, bearerToken } = await createSupabaseForRequest(req);
    const { data: userData } = bearerToken
      ? await supabase.auth.getUser(bearerToken)
      : await supabase.auth.getUser();

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        ...parsed.data,
        user_id: userData?.user?.id ?? null,
        is_approved: true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to submit review';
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

  const raw = await req.json();
  const schema = z.object({ id: z.string().uuid(), is_approved: z.boolean() });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid review update' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('reviews')
    .update({ is_approved: parsed.data.is_approved })
    .eq('id', parsed.data.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'MODERATE_REVIEW', 'review', parsed.data.id, {
    is_approved: parsed.data.is_approved,
  });
  return NextResponse.json(data);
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
    return NextResponse.json({ error: 'Valid review ID required' }, { status: 400 });
  }

  const { error } = await auth.supabase.from('reviews').delete().eq('id', idCheck.data);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_REVIEW', 'review', idCheck.data);
  return NextResponse.json({ success: true });
}
