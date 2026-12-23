import 'server-only';
import { z } from 'zod';

// ─── Bounded In-Memory Rate Limiter ─────────────────────────────────────────
interface RateBucket {
  count: number;
  resetAt: number;
}

const RATE_STORE = new Map<string, RateBucket>();
const MAX_BUCKETS = 10_000;

const IP_REGEX = /^[a-fA-F0-9:.]{3,45}$/;

function normalizeIpCandidate(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 45);
  return IP_REGEX.test(trimmed) ? trimmed : null;
}

export function getClientIp(req: Request): string {
  // Prefer trusted platform-set headers over client-mutable x-real-ip / x-forwarded-for
  const vercelForwarded = normalizeIpCandidate(req.headers.get('x-vercel-forwarded-for')?.split(',')[0] ?? null);
  if (vercelForwarded) return vercelForwarded;

  const cfIp = normalizeIpCandidate(req.headers.get('cf-connecting-ip'));
  if (cfIp) return cfIp;

  const flyIp = normalizeIpCandidate(req.headers.get('fly-client-ip'));
  if (flyIp) return flyIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean);
    const rightmost = normalizeIpCandidate(parts[parts.length - 1] ?? null);
    if (rightmost) return rightmost;
  }

  const realIp = normalizeIpCandidate(req.headers.get('x-real-ip'));
  if (realIp) return realIp;

  return '127.0.0.1';
}

export async function checkDistributedRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    try {
      const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
      const res = await fetch(`${redisUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', `rl:${key}`],
          ['EXPIRE', `rl:${key}`, windowSec, 'NX'],
        ]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        return {
          allowed: count <= maxRequests,
          remaining: Math.max(0, maxRequests - count),
          retryAfterSeconds: windowSec,
        };
      }
    } catch {
      // Fall back to bounded local rate limiter if Redis is temporarily unreachable
    }
  }
  return checkRateLimit(key, maxRequests, windowMs);
}

export function sanitizeDbError(err: unknown, fallback = 'Request could not be completed'): string {
  if (err && typeof err === 'object' && 'message' in err) {
    console.error('[DB_ERROR]', (err as { message: unknown }).message);
  } else if (err) {
    console.error('[DB_ERROR]', err);
  }
  return fallback;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();

  if (RATE_STORE.size > MAX_BUCKETS) {
    for (const [k, v] of RATE_STORE.entries()) {
      if (v.resetAt <= now) RATE_STORE.delete(k);
    }
    if (RATE_STORE.size > MAX_BUCKETS) {
      const oldestKey = RATE_STORE.keys().next().value;
      if (oldestKey) RATE_STORE.delete(oldestKey);
    }
  }

  const bucket = RATE_STORE.get(key);
  if (!bucket || bucket.resetAt <= now) {
    RATE_STORE.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.count),
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

// ─── Same-Origin Verification (CSRF defense-in-depth) ───────────────────────
export function verifySameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!origin || !host) {
    // Allow non-browser server-to-server calls without Origin header (still requires Bearer JWT).
    return !origin;
  }
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

// ─── Sanitizers & Safe Helpers ──────────────────────────────────────────────
export function sanitizeText(value: string, maxLen = 1000): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || (process.env.NODE_ENV === 'development' && parsed.protocol === 'http:');
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// ─── Binary Image Validation (Magic Bytes + Size + MIME) ───────────────────
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export async function validateUploadedImage(file: File): Promise<{
  ok: boolean;
  error?: string;
  extension?: 'jpg' | 'png' | 'webp';
  contentType?: string;
  buffer?: Buffer;
}> {
  if (!file || typeof file.arrayBuffer !== 'function') {
    return { ok: false, error: 'No valid file provided.' };
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'Image must be between 1 byte and 5 MB.' };
  }
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    return { ok: false, error: 'Only JPEG, PNG, and WebP images are permitted.' };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buf = Buffer.from(arrayBuffer);
  if (buf.length < 12) {
    return { ok: false, error: 'Corrupted or incomplete image file.' };
  }

  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  const isWebp =
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg) return { ok: true, extension: 'jpg', contentType: 'image/jpeg', buffer: buf };
  if (isPng) return { ok: true, extension: 'png', contentType: 'image/png', buffer: buf };
  if (isWebp) return { ok: true, extension: 'webp', contentType: 'image/webp', buffer: buf };

  return { ok: false, error: 'File contents do not match an allowed image signature (JPEG/PNG/WebP).' };
}

// ─── Zod Validation Schemas ─────────────────────────────────────────────────
const safeUrlSchema = z
  .string()
  .max(1500)
  .refine(isSafeImageUrl, 'Image URL must be a relative path or HTTPS URL')
  .optional()
  .default('');

export const productCreateSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(140),
  description: z.string().trim().max(3000).optional().default(''),
  price: z.coerce.number().finite().positive('Price must be greater than 0').max(10_000_000),
  compare_at_price: z.coerce.number().finite().nonnegative().max(10_000_000).nullable().optional(),
  category: z.string().trim().min(1).max(60).optional().default('Uncategorized'),
  image: safeUrlSchema,
  images: z.array(z.string().max(1500).refine(isSafeImageUrl, 'Invalid gallery URL')).max(8).optional().default([]),
  sku: z.string().trim().max(64).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(100_000).optional().default(25),
  low_stock_threshold: z.coerce.number().int().min(0).max(10_000).optional().default(5),
  is_featured: z.boolean().optional().default(false),
  is_bestseller: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  material: z.string().trim().max(120).optional().default('18k Gold Plated Brass'),
  weight: z.string().trim().max(60).optional().default('12g'),
  dimensions: z.string().trim().max(120).optional().default('Standard Fit'),
});

export const productUpdateSchema = productCreateSchema.partial().extend({
  id: z.string().uuid('Invalid product ID'),
});

export const shippingSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,20}$/, 'Enter a valid phone number'),
  address: z.string().trim().min(5, 'Full address is required').max(400),
  city: z.string().trim().min(2, 'City is required').max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9\s-]{4,12}$/, 'Enter a valid postal/pin code'),
  email: z.string().trim().email('Enter a valid email').max(160).optional().or(z.literal('')),
});

export const PAYMENT_PROOF_PATH_REGEX = /^proofs\/[0-9a-f-]+\.(jpg|png|webp)$/;

export const orderCreateSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        quantity: z.coerce.number().int().min(1).max(50),
      })
    )
    .min(1, 'Cart cannot be empty')
    .max(50),
  shipping: shippingSchema,
  coupon_code: z.string().trim().max(32).optional().nullable(),
  payment_proof_url: z
    .string()
    .trim()
    .regex(PAYMENT_PROOF_PATH_REGEX, 'Invalid payment proof reference')
    .optional()
    .nullable(),
  customer_email: z.string().trim().email().max(160).optional().nullable(),
  dpdp_consent: z.literal(true, { error: 'Please accept the privacy policy and terms.' }),
});

export const orderAdminUpdateSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
  status: z
    .enum(['Pending Verification', 'Verified', 'Processing', 'Shipped', 'Delivered', 'Cancelled'])
    .optional(),
  payment_status: z
    .enum(['Unpaid', 'Pending Review', 'Verified', 'Rejected', 'Refunded'])
    .optional(),
  tracking_number: z.string().trim().max(120).nullable().optional(),
  admin_notes: z.string().trim().max(2000).nullable().optional(),
});

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, 'Code must be 3-24 uppercase alphanumeric characters'),
  description: z.string().trim().max(300).optional().default(''),
  discount_type: z.enum(['percent', 'fixed']),
  discount_value: z.coerce.number().finite().positive().max(100_000),
  min_order_amount: z.coerce.number().finite().nonnegative().max(1_000_000).optional().default(0),
  max_discount: z.coerce.number().finite().nonnegative().max(1_000_000).nullable().optional(),
  usage_limit: z.coerce.number().int().positive().max(1_000_000).nullable().optional(),
  is_active: z.boolean().optional().default(true),
  expires_at: z.string().datetime().nullable().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens')
    .max(80)
    .optional(),
  description: z.string().trim().max(400).optional().default(''),
  image_url: safeUrlSchema,
  display_order: z.coerce.number().int().min(0).max(999).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

export const reviewSchema = z.object({
  product_id: z.string().min(1).max(120),
  author_name: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(''),
  comment: z.string().trim().min(5).max(1200),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(160),
});

export const newsletterSubscribeSchema = newsletterSchema.extend({ consent: z.literal(true, { error: 'Please consent to newsletter emails.' }) });

export const storeSettingsSchema = z.object({
  store_name: z.string().trim().min(2).max(80).optional(),
  announcement_text: z.string().trim().min(2).max(240).optional(),
  upi_id: z.string().trim().min(3).max(120).optional(),
  whatsapp_number: z.string().trim().regex(/^\d{8,15}$/, 'WhatsApp number must be 8-15 digits with country code').optional(),
  support_email: z.string().trim().email().max(160).optional(),
  support_phone: z.string().trim().min(6).max(30).optional(),
  gpay_qr_url: safeUrlSchema,
  free_shipping_threshold: z.coerce.number().finite().nonnegative().max(1_000_000).optional(),
  shipping_fee: z.coerce.number().finite().nonnegative().max(10_000).optional(),
  maintenance_mode: z.boolean().optional(),
});

export const userAdminUpdateSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(25).nullable().optional(),
  is_admin: z.boolean().optional(),
  is_active: z.boolean().optional(),
});
