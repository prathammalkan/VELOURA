import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  newsletterSchema,
  sanitizeDbError,
  verifySameOrigin,
} from '@/lib/security';
import { tryCreateAdminClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`newsletter-unsub:${getClientIp(req)}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests. Please wait shortly.' }, { status: 429 });
  }

  const adminClient = tryCreateAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      { error: 'Unsubscribe service requires server admin configuration.' },
      { status: 503 }
    );
  }

  try {
    const raw = await req.json();
    const parsed = newsletterSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter a valid email address.' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const { error } = await adminClient
      .from('newsletter_subscribers')
      .update({ status: 'unsubscribed', unsubscribed_at: new Date().toISOString() })
      .eq('email', email);

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Could not process unsubscribe request.') }, { status: 500 });
    }

    // Generic success regardless of existence to avoid email enumeration
    return NextResponse.json({
      success: true,
      message: 'If that email was subscribed, it has been unsubscribed from Veloura Privé communications.',
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Unsubscribe failed') }, { status: 500 });
  }
}
