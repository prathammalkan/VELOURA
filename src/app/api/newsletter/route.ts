import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
  newsletterSchema,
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
    .from('newsletter_subscribers')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data || []);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = checkRateLimit(`newsletter:${getClientIp(req)}`, 8, 60_000);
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

    const { supabase } = await createSupabaseForRequest(req);
    const { error } = await supabase
      .from('newsletter_subscribers')
      .upsert({ email: parsed.data.email.toLowerCase(), status: 'subscribed' }, { onConflict: 'email' });

    if (error) {
      // Graceful acceptance if table hasn't been migrated yet
      return NextResponse.json({ success: true, message: 'Thank you for joining Veloura Privé.' });
    }

    return NextResponse.json({ success: true, message: 'Welcome to Veloura Privé. Enjoy 10% off with VELOURA10!' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Subscription failed';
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
    return NextResponse.json({ error: 'Valid subscriber ID required' }, { status: 400 });
  }

  const { error } = await auth.supabase.from('newsletter_subscribers').delete().eq('id', idCheck.data);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(auth.supabase, auth.user, 'DELETE_SUBSCRIBER', 'newsletter', idCheck.data);
  return NextResponse.json({ success: true });
}
