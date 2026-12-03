import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  reviewSchema,
  sanitizeDbError,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  getOptionalUser,
  recordAuditLog,
  requireAdmin,
  tryCreateAdminClient,
} from '@/lib/supabase/server';
import { z } from 'zod';

const PUBLIC_REVIEW_COLUMNS = 'id, product_id, author_name, rating, title, comment, is_approved, created_at';

export async function GET(req: Request) {
  try {
    const { supabase } = await createSupabaseForRequest(req);
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('product_id');

    let query = supabase
      .from('reviews')
      .select(PUBLIC_REVIEW_COLUMNS)
      .eq('is_approved', true)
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

  const limit = await checkDistributedRateLimit(`review:${getClientIp(req)}`, 8, 60_000);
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

    const { supabase, user } = await getOptionalUser(req);
    const writer = tryCreateAdminClient() ?? supabase;

    if (!tryCreateAdminClient() && !user) {
      return NextResponse.json(
        { error: 'Please sign in to submit a review.' },
        { status: 401 }
      );
    }

    const { data, error } = await writer
      .from('reviews')
      .insert({
        ...parsed.data,
        user_id: user?.id ?? null,
        is_approved: false,
      })
      .select(PUBLIC_REVIEW_COLUMNS)
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Could not submit review') }, { status: 400 });
    }
    return NextResponse.json({ ...data, pendingModeration: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to submit review') }, { status: 500 });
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
    .select(PUBLIC_REVIEW_COLUMNS)
    .single();

  if (error) {
    return NextResponse.json({ error: sanitizeDbError(error, 'Failed to moderate review') }, { status: 400 });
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
    return NextResponse.json({ error: sanitizeDbError(error, 'Failed to delete review') }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_REVIEW', 'review', idCheck.data);
  return NextResponse.json({ success: true });
}
