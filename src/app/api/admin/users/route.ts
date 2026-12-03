import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  sanitizeDbError,
  userAdminUpdateSchema,
  verifySameOrigin,
} from '@/lib/security';
import { recordAuditLog, requireAdmin } from '@/lib/supabase/server';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from('users')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: sanitizeDbError(error, 'Failed to load users') }, { status: 500 });
  }
  return NextResponse.json(data || []);
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`admin-users:${getClientIp(req)}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const raw = await req.json();
    const parsed = userAdminUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid user update' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;

    // Security guard: prevent admin from demoting or suspending themselves
    if (id === auth.user.id && (updates.is_admin === false || updates.is_active === false)) {
      return NextResponse.json(
        { error: 'Self-lockout protection: you cannot revoke your own admin role or deactivate your own account.' },
        { status: 400 }
      );
    }

    // Security guard: prevent removing the last active administrator
    if (updates.is_admin === false || updates.is_active === false) {
      const { count } = await auth.supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('is_admin', true)
        .eq('is_active', true);
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: 'At least one active administrator must remain.' },
          { status: 400 }
        );
      }
    }

    const { data, error } = await auth.supabase
      .from('users')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to update user') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_USER', 'user', id, updates);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update user';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
