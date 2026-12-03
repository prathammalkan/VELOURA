import { NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  getClientIp,
  sanitizeDbError,
  validateUploadedImage,
  verifySameOrigin,
} from '@/lib/security';
import {
  recordAuditLog,
  requireAdmin,
  tryCreateAdminClient,
} from '@/lib/supabase/server';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`upload:${getClientIp(req)}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many upload attempts. Please wait.' }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const purpose = String(formData.get('purpose') || 'payment-proof');

    if (!file) {
      return NextResponse.json({ error: 'No image file received.' }, { status: 400 });
    }

    const validated = await validateUploadedImage(file);
    if (!validated.ok || !validated.buffer || !validated.extension) {
      return NextResponse.json({ error: validated.error || 'Invalid image' }, { status: 400 });
    }

    // Product & store assets require verified Admin privileges
    if (purpose === 'product-asset' || purpose === 'store-asset') {
      const auth = await requireAdmin(req);
      if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
      }

      const folder = purpose === 'store-asset' ? 'store' : 'products';
      const filePath = `${folder}/${crypto.randomUUID()}.${validated.extension}`;

      const { error: uploadError } = await auth.supabase.storage
        .from('veloura-assets')
        .upload(filePath, validated.buffer, {
          contentType: validated.contentType,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json({ error: sanitizeDbError(uploadError, 'Asset upload failed') }, { status: 500 });
      }

      const { data: pub } = auth.supabase.storage.from('veloura-assets').getPublicUrl(filePath);
      await recordAuditLog(auth.supabase, auth.user, 'UPLOAD_ASSET', 'storage', filePath, { purpose });
      return NextResponse.json({ success: true, url: pub.publicUrl, path: filePath });
    }

    // Payment proofs go into private payment-proofs bucket strictly via service_role
    const adminClient = tryCreateAdminClient();
    if (!adminClient) {
      return NextResponse.json(
        { error: 'Payment proof upload is unavailable: missing server storage credentials.' },
        { status: 503 }
      );
    }

    const fileName = `proofs/${crypto.randomUUID()}.${validated.extension}`;
    const { error: proofError } = await adminClient.storage
      .from('payment-proofs')
      .upload(fileName, validated.buffer, {
        contentType: validated.contentType,
        cacheControl: '3600',
        upsert: false,
      });

    if (proofError) {
      return NextResponse.json({ error: sanitizeDbError(proofError, 'Failed to store payment proof') }, { status: 500 });
    }

    return NextResponse.json({ success: true, url: fileName, path: fileName });
  } catch (err) {
    return NextResponse.json({ error: sanitizeDbError(err, 'Upload failed') }, { status: 500 });
  }
}
