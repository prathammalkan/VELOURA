import { NextResponse } from 'next/server';
import { categorySchema, sanitizeDbError, verifySameOrigin } from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
} from '@/lib/supabase/server';
import { z } from 'zod';

export async function GET(req: Request) {
  try {
    const { supabase } = await createSupabaseForRequest(req);
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('display_order', { ascending: true });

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

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = categorySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid category data' },
        { status: 400 }
      );
    }

    const slug =
      parsed.data.slug ||
      parsed.data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    const { data, error } = await auth.supabase
      .from('categories')
      .insert({ ...parsed.data, slug })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to create category') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'CREATE_CATEGORY', 'category', data.id, {
      name: data.name,
    });
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create category';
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
  const patchSchema = categorySchema.partial().extend({ id: z.string().uuid() });
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid category update' }, { status: 400 });
  }

  const { id, ...updates } = parsed.data;
  const { data, error } = await auth.supabase
    .from('categories')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'UPDATE_CATEGORY', 'category', id, updates);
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
    return NextResponse.json({ error: 'Valid category ID required' }, { status: 400 });
  }

  const { error } = await auth.supabase.from('categories').delete().eq('id', idCheck.data);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_CATEGORY', 'category', idCheck.data);
  return NextResponse.json({ success: true });
}
