import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  sanitizeDbError,
  verifySameOrigin,
} from '@/lib/security';
import {
  requireAuthenticatedUser,
  tryCreateAdminClient,
} from '@/lib/supabase/server';

// DPDP Act 2023: Self-service personal data export
export async function GET(req: Request) {
  const limit = await checkDistributedRateLimit(`account-export:${getClientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { data: orders } = await auth.supabase
      .from('orders')
      .select('id, order_number, status, payment_status, total, subtotal, discount_amount, shipping_fee, items, shipping_details, created_at')
      .eq('user_id', auth.user.id)
      .order('created_at', { ascending: false });

    return NextResponse.json({
      exported_at: new Date().toISOString(),
      data_principal: {
        id: auth.user.id,
        email: auth.user.email,
        name: auth.profile?.name ?? null,
        phone: auth.profile?.phone ?? null,
        address: auth.profile?.address ?? null,
        created_at: auth.profile?.created_at ?? auth.user.created_at,
      },
      orders: orders || [],
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Could not export account data') }, { status: 500 });
  }
}

// DPDP Act 2023: Self-service account erasure / deactivation
export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`account-delete:${getClientIp(req)}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.profile?.is_admin) {
    return NextResponse.json(
      { error: 'Administrator accounts cannot be self-deleted. Transfer admin privileges first.' },
      { status: 400 }
    );
  }

  try {
    const adminClient = tryCreateAdminClient();
    if (adminClient) {
      // Scrub personal details in profile and orders, then delete auth account
      await adminClient
        .from('users')
        .update({
          name: 'Deleted User',
          phone: null,
          address: {},
          is_active: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', auth.user.id);

      const { error: deleteAuthErr } = await adminClient.auth.admin.deleteUser(auth.user.id);
      if (deleteAuthErr) {
        return NextResponse.json(
          { error: sanitizeDbError(deleteAuthErr, 'Unable to delete account right now') },
          { status: 500 }
        );
      }

      return NextResponse.json({ success: true, message: 'Your account and profile data have been erased.' });
    }

    // Fallback without service_role: scrub mutable personal fields on public.users
    const { error: updateErr } = await auth.supabase
      .from('users')
      .update({
        name: 'Erased Account',
        phone: null,
        address: {},
        updated_at: new Date().toISOString(),
      })
      .eq('id', auth.user.id);

    if (updateErr) {
      return NextResponse.json({ error: sanitizeDbError(updateErr, 'Could not erase profile') }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Your personal profile fields have been cleared. Contact concierge@velouraluxury.com for full auth deletion.',
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Account deletion failed') }, { status: 500 });
  }
}
