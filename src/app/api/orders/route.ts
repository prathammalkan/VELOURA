import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  orderAdminUpdateSchema,
  orderCreateSchema,
  sanitizeDbError,
  verifySameOrigin,
  validateUploadedImage,
} from '@/lib/security';
import {
  getOptionalUser,
  recordAuditLog,
  requireAdmin,
  requireAuthenticatedUser,
  tryCreateAdminClient,
} from '@/lib/supabase/server';
import { sendOrderConfirmationEmail } from '@/lib/email';
import { z } from 'zod';

const SAFE_RPC_ERROR_PREFIXES = [
  'Order must include at least one item',
  'Invalid item quantity',
  'Product not available',
  'Insufficient stock',
  'Invalid payment proof',
];

function extractSafeOrderError(message: string): string {
  for (const prefix of SAFE_RPC_ERROR_PREFIXES) {
    if (message.includes(prefix)) {
      return message;
    }
  }
  return 'Unable to place order. Please verify item availability and try again.';
}

export async function GET(req: Request) {
  const limit = await checkDistributedRateLimit(`orders-get:${getClientIp(req)}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    let query = auth.supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (!auth.profile?.is_admin) {
      query = query.eq('user_id', auth.user.id);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to load orders') }, { status: 500 });
    }
    return NextResponse.json(data || []);
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to load orders') }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`orders-post:${getClientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a minute and retry.' },
      { status: 429 }
    );
  }

  const adminClient = tryCreateAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      { error: 'Checkout service is not configured. Missing server service-role credentials.' },
      { status: 503 }
    );
  }

  try {
    const length = Number(req.headers.get('content-length') || 0);
    if (length > 4_400_000) return NextResponse.json({ error: 'Checkout payload too large.' }, { status: 413 });
    let raw: unknown;
    let proof: Awaited<ReturnType<typeof validateUploadedImage>> | undefined;
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const form = await req.formData();
      const order = form.get('order');
      if (typeof order !== 'string' || order.length > 100_000) return NextResponse.json({ error: 'Invalid checkout payload.' }, { status: 400 });
      raw = JSON.parse(order);
      const file = form.get('proof');
      if (file !== null) {
        if (typeof file === 'string' || file.size > 4 * 1024 * 1024) return NextResponse.json({ error: 'Payment screenshot must be under 4 MB.' }, { status: 400 });
        proof = await validateUploadedImage(file);
        if (!proof.ok || !proof.buffer || !proof.extension) return NextResponse.json({ error: proof.error || 'Invalid image.' }, { status: 400 });
      }
    } else {
      raw = await req.json();
    }
    const parsed = orderCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid checkout payload' },
        { status: 400 }
      );
    }

    const { user } = await getOptionalUser(req);
    const { items, shipping, coupon_code, payment_proof_url, customer_email } = parsed.data;
    if (payment_proof_url) return NextResponse.json({ error: 'Submit payment screenshot with checkout, not a file reference.' }, { status: 400 });
    const emailToSave = customer_email || shipping.email || user?.email || null;

    // Invoke hardened create_secure_order exclusively via server-side service_role client
    const { data: rpcRows, error: rpcError } = await adminClient.rpc('create_secure_order', {
      p_user_id: user?.id ?? null,
      p_items: items,
      p_shipping: shipping,
      p_coupon_code: coupon_code || null,
      p_payment_proof_url: null,
      p_customer_email: emailToSave,
    });

    if (rpcError || !Array.isArray(rpcRows) || rpcRows.length === 0) {
      const msg = rpcError?.message || 'Could not place order';
      console.error('[ORDER_CREATE_ERROR]', msg);
      return NextResponse.json({ error: extractSafeOrderError(msg) }, { status: 400 });
    }

    const created = rpcRows[0] as { order_id: string; order_number: string; total_amount: number };
    // Only a successfully created order can cause a proof object to be stored.
    let warning: string | undefined;
    let paymentStatus = 'Unpaid';
    if (proof?.buffer && proof.extension) {
      const path = `proofs/${created.order_id}.${proof.extension}`;
      try {
        const bucket = adminClient.storage.from('payment-proofs');
        const { error: uploadError } = await bucket.upload(path, proof.buffer, {
          contentType: proof.contentType, upsert: false, cacheControl: '0',
        });
        if (uploadError) throw uploadError;
        const { data: updated, error: updateError } = await adminClient.from('orders')
          .update({ payment_proof_url: path, payment_status: 'Pending Review' })
          .eq('id', created.order_id).eq('payment_status', 'Unpaid').select('id').maybeSingle();
        if (updateError || !updated) {
          // Do not retry creating the order. Best-effort removal of unlinked object.
          await bucket.remove([path]);
          throw updateError || new Error('Proof link failed');
        }
        paymentStatus = 'Pending Review';
      } catch {
        warning = 'Order placed. Payment screenshot could not be saved; share it with support using your order number.';
      }
    }
    if (emailToSave) {
      await sendOrderConfirmationEmail(emailToSave, created.order_number || created.order_id, created.total_amount);
    }

    return NextResponse.json(
      {
        success: true,
        warning,
        order: {
          id: created.order_id,
          order_number: created.order_number,
          total: created.total_amount,
          status: 'Pending Verification',
          payment_status: paymentStatus,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Checkout failed') }, { status: 500 });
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
    const parsed = orderAdminUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid order update payload' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;

    // Fetch existing order state before updating so cancellation stock restoration runs at most once
    const { data: existingOrder, error: fetchError } = await auth.supabase
      .from('orders')
      .select('id, status, items, stock_restored')
      .eq('id', id)
      .single();

    if (fetchError || !existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const { data, error } = await auth.supabase
      .from('orders')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to update order') }, { status: 400 });
    }

    let stockRestored = false;
    const isCancelling =
      updates.status === 'Cancelled' &&
      existingOrder.status !== 'Cancelled' &&
      existingOrder.stock_restored !== true;

    if (isCancelling) {
      const adminClient = tryCreateAdminClient() ?? auth.supabase;
      const { data: restoredByRpc, error: restoreRpcErr } = await adminClient.rpc('restore_order_stock', {
        p_order_id: id,
      });

      if (!restoreRpcErr && restoredByRpc === true) {
        stockRestored = true;
      } else {
        // Fallback restoration if migration 02 RPC hasn't been applied yet
        const items = Array.isArray(existingOrder.items)
          ? (existingOrder.items as Array<{ id?: string; quantity?: number }>)
          : [];
        for (const item of items) {
          const qty = Number(item.quantity || 0);
          if (!item.id || qty <= 0) continue;
          const { data: prod } = await adminClient
            .from('products')
            .select('id, stock')
            .eq('id', item.id)
            .single();
          if (prod && typeof prod.stock === 'number') {
            await adminClient
              .from('products')
              .update({ stock: prod.stock + qty, updated_at: new Date().toISOString() })
              .eq('id', prod.id);
          }
        }
        await adminClient.from('orders').update({ stock_restored: true }).eq('id', id);
        stockRestored = true;
      }
    }

    await recordAuditLog(auth.supabase, auth.user, 'UPDATE_ORDER', 'order', id, {
      ...updates,
      ...(stockRestored ? { stock_restored: true } : {}),
    });
    return NextResponse.json({ ...data, stock_restored: stockRestored || data.stock_restored });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to update order') }, { status: 500 });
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

  try {
    const { searchParams } = new URL(req.url);
    const idCheck = z.string().uuid('Invalid order ID').safeParse(searchParams.get('id'));
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Valid order ID is required' }, { status: 400 });
    }

    const { error } = await auth.supabase.from('orders').delete().eq('id', idCheck.data);
    if (error) {
      return NextResponse.json({ error: sanitizeDbError(error, 'Failed to delete order') }, { status: 400 });
    }

    await recordAuditLog(auth.supabase, auth.user, 'DELETE_ORDER', 'order', idCheck.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Failed to delete order') }, { status: 500 });
  }
}
