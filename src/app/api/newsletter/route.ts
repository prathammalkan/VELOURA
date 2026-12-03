import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  newsletterSchema,
  sanitizeDbError,
  verifySameOrigin,
} from '@/lib/security';
import {
  createSupabaseForRequest,
  recordAuditLog,
  requireAdmin,
  tryCreateAdminClient,
} from '@/lib/supabase/server';
import { z } from 'zod';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from('newsletter_subscribers')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: sanitizeDbError(error, 'Failed to load subscribers') }, { status: 500 });
  }
  return NextResponse.json(data || []);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`newsletter:${getClientIp(req)}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 });
  }

  try {
    const raw = await req.json();
    const parsed = newsletterSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const adminClient = tryCreateAdminClient();

    if (adminClient) {
      const { error } = await adminClient
        .from('newsletter_subscribers')
        .upsert(
          { email: normalizedEmail, status: 'subscribed', unsubscribed_at: null },
          { onConflict: 'email' }
        );

      if (error) {
        return NextResponse.json(
          { error: sanitizeDbError(error, 'Could not subscribe at this moment.') },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Welcome to Veloura Privé. Enjoy 10% off with VELOURA10!',
      });
    }

    // Fallback when service_role is not configured: use INSERT-only and handle duplicate email cleanly
    const { supabase } = await createSupabaseForRequest(req);
    const { error } = await supabase
      .from('newsletter_subscribers')
      .insert({ email: normalizedEmail, status: 'subscribed' });

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({
          success: true,
          message: 'You are already part of Veloura Privé. Use code VELOURA10 for 10% off!',
        });
      }
      return NextResponse.json(
        { error: sanitizeDbError(error, 'Could not complete newsletter subscription.') },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, message: 'Welcome to Veloura Privé. Enjoy 10% off with VELOURA10!' });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Subscription failed') }, { status: 500 });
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
    return NextResponse.json({ error: 'Valid subscriber ID required' }, { status: 400 });
  }

  const { error } = await auth.supabase.from('newsletter_subscribers').delete().eq('id', idCheck.data);
  if (error) {
    return NextResponse.json({ error: sanitizeDbError(error, 'Failed to delete subscriber') }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_SUBSCRIBER', 'newsletter', idCheck.data);
  return NextResponse.json({ success: true });
}
