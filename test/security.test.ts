import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  categorySchema,
  checkRateLimit,
  couponSchema,
  escapeCsvCell,
  getClientIp,
  isSafeImageUrl,
  orderCreateSchema,
  newsletterSubscribeSchema,
  PAYMENT_PROOF_PATH_REGEX,
  reviewSchema,
  sanitizeDbError,
  sanitizeText,
  shippingSchema,
  validateUploadedImage,
  verifySameOrigin,
} from '@/lib/security';

const req = (headers: Record<string, string>) => new Request('https://shop.example/api', { headers });

describe('getClientIp', () => {
  it('prefers the platform-set Vercel header over client-controlled ones', () => {
    const ip = getClientIp(req({ 'x-vercel-forwarded-for': '203.0.113.9', 'x-forwarded-for': '1.1.1.1' }));
    expect(ip).toBe('203.0.113.9');
  });

  it('uses the rightmost x-forwarded-for hop (the one the proxy appended)', () => {
    expect(getClientIp(req({ 'x-forwarded-for': '6.6.6.6, 198.51.100.4' }))).toBe('198.51.100.4');
  });

  it('rejects malformed header values and falls back to loopback', () => {
    expect(getClientIp(req({ 'x-forwarded-for': '<script>alert(1)</script>' }))).toBe('127.0.0.1');
    expect(getClientIp(req({}))).toBe('127.0.0.1');
  });
});

describe('checkRateLimit', () => {
  afterEach(() => vi.useRealTimers());

  it('allows requests up to the limit, then blocks with a retry hint', () => {
    const key = `limit-${Math.random()}`;
    expect(checkRateLimit(key, 2, 60_000)).toMatchObject({ allowed: true, remaining: 1 });
    expect(checkRateLimit(key, 2, 60_000)).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it('keeps separate buckets per key', () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    checkRateLimit(a, 1, 60_000);
    expect(checkRateLimit(a, 1, 60_000).allowed).toBe(false);
    expect(checkRateLimit(b, 1, 60_000).allowed).toBe(true);
  });

  it('resets after the window elapses', () => {
    vi.useFakeTimers();
    const key = `reset-${Math.random()}`;
    checkRateLimit(key, 1, 1_000);
    expect(checkRateLimit(key, 1, 1_000).allowed).toBe(false);
    vi.advanceTimersByTime(1_001);
    expect(checkRateLimit(key, 1, 1_000).allowed).toBe(true);
  });
});

describe('verifySameOrigin (CSRF defense-in-depth)', () => {
  it('accepts matching origin and host', () => {
    expect(verifySameOrigin(req({ origin: 'https://shop.example', host: 'shop.example' }))).toBe(true);
  });

  it('rejects a cross-site origin', () => {
    expect(verifySameOrigin(req({ origin: 'https://evil.example', host: 'shop.example' }))).toBe(false);
  });

  it('allows server-to-server calls that carry no Origin header', () => {
    expect(verifySameOrigin(req({ host: 'shop.example' }))).toBe(true);
  });

  it('rejects an unparseable origin', () => {
    expect(verifySameOrigin(req({ origin: 'not a url', host: 'shop.example' }))).toBe(false);
  });
});

describe('sanitizers', () => {
  it('strips control characters, trims and truncates', () => {
    expect(sanitizeText('  hi\u0000 there\u0007  ')).toBe('hi there');
    expect(sanitizeText('abcdef', 3)).toBe('abc');
  });

  it('never leaks internal DB error text to the caller', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const message = sanitizeDbError(new Error('relation "orders" does not exist'));
    expect(message).toBe('Request could not be completed');
    expect(message).not.toContain('orders');
    spy.mockRestore();
  });

  it('neutralizes spreadsheet formula injection in CSV cells', () => {
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(escapeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(escapeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(escapeCsvCell('plain')).toBe('"plain"');
    expect(escapeCsvCell(null)).toBe('""');
  });
});

describe('isSafeImageUrl', () => {
  it('allows relative paths and https URLs', () => {
    expect(isSafeImageUrl('')).toBe(true);
    expect(isSafeImageUrl('/images/ring.png')).toBe(true);
    expect(isSafeImageUrl('https://cdn.example/ring.png')).toBe(true);
  });

  it('blocks protocol-relative, javascript:, data: and plain http URLs', () => {
    expect(isSafeImageUrl('//evil.example/x.png')).toBe(false);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('data:image/png;base64,AAAA')).toBe(false);
    expect(isSafeImageUrl('http://cdn.example/ring.png')).toBe(false);
  });
});

describe('validateUploadedImage (magic-byte check)', () => {
  const file = (bytes: number[], type: string) => new File([new Uint8Array(bytes)], 'upload', { type });
  const pad = (head: number[]) => [...head, ...new Array(16).fill(0)];

  it('accepts a real PNG signature', async () => {
    const png = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = await validateUploadedImage(file(png, 'image/png'));
    expect(result).toMatchObject({ ok: true, extension: 'png', contentType: 'image/png' });
  });

  it('accepts a real JPEG signature', async () => {
    const result = await validateUploadedImage(file(pad([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'));
    expect(result).toMatchObject({ ok: true, extension: 'jpg' });
  });

  it('rejects a file whose claimed MIME type does not match its contents', async () => {
    const result = await validateUploadedImage(file(pad([0x3c, 0x68, 0x74, 0x6d, 0x6c]), 'image/png'));
    expect(result.ok).toBe(false);
  });

  it('rejects disallowed MIME types such as SVG', async () => {
    const result = await validateUploadedImage(file(pad([0x3c, 0x73, 0x76, 0x67]), 'image/svg+xml'));
    expect(result).toMatchObject({ ok: false });
  });

  it('rejects empty files', async () => {
    const result = await validateUploadedImage(file([], 'image/png'));
    expect(result.ok).toBe(false);
  });
});

describe('zod schemas', () => {
  const shipping = {
    name: 'Asha Patel',
    phone: '+91 98765 43210',
    address: '12 MG Road',
    city: 'Rajkot',
    pincode: '360001',
  };

  it('accepts a valid order and rejects an empty cart', () => {
    const ok = orderCreateSchema.safeParse({ items: [{ id: 'p1', quantity: 2 }], shipping, dpdp_consent: true });
    expect(ok.success).toBe(true);
    const empty = orderCreateSchema.safeParse({ items: [], shipping });
    expect(empty.success).toBe(false);
  });

  it('requires explicit consent at the checkout and newsletter boundaries', () => {
    const order = { items: [{ id: 'p1', quantity: 1 }], shipping };
    expect(orderCreateSchema.safeParse(order).success).toBe(false);
    expect(orderCreateSchema.safeParse({ ...order, dpdp_consent: false }).success).toBe(false);
    expect(newsletterSubscribeSchema.safeParse({ email: 'test@example.com' }).success).toBe(false);
    expect(newsletterSubscribeSchema.safeParse({ email: 'test@example.com', consent: true }).success).toBe(true);
  });

  it('bounds item quantity to prevent abuse', () => {
    const tooMany = orderCreateSchema.safeParse({ items: [{ id: 'p1', quantity: 51 }], shipping, dpdp_consent: true });
    expect(tooMany.success).toBe(false);
  });

  it('validates shipping phone numbers', () => {
    expect(shippingSchema.safeParse({ ...shipping, phone: 'abc' }).success).toBe(false);
  });

  it('only accepts payment proof references inside the proofs/ folder', () => {
    expect(PAYMENT_PROOF_PATH_REGEX.test('proofs/3f2a-9b.png')).toBe(true);
    expect(PAYMENT_PROOF_PATH_REGEX.test('../etc/passwd')).toBe(false);
    expect(PAYMENT_PROOF_PATH_REGEX.test('proofs/x.exe')).toBe(false);
  });

  it('normalizes and validates coupon codes', () => {
    const parsed = couponSchema.parse({ code: ' save10 ', discount_type: 'percent', discount_value: 10 });
    expect(parsed.code).toBe('SAVE10');
    expect(couponSchema.safeParse({ code: 'no spaces!', discount_type: 'fixed', discount_value: 5 }).success).toBe(false);
    expect(couponSchema.safeParse({ code: 'OK123', discount_type: 'percent', discount_value: -1 }).success).toBe(false);
  });

  it('restricts review ratings to 1-5', () => {
    const base = { product_id: 'p1', author_name: 'Ravi', comment: 'Lovely piece' };
    expect(reviewSchema.safeParse({ ...base, rating: 5 }).success).toBe(true);
    expect(reviewSchema.safeParse({ ...base, rating: 6 }).success).toBe(false);
    expect(reviewSchema.safeParse({ ...base, rating: 0 }).success).toBe(false);
  });

  it('forces category slugs to lowercase URL-safe values', () => {
    expect(categorySchema.parse({ name: 'Rings', slug: ' Gold-Rings ' }).slug).toBe('gold-rings');
    expect(categorySchema.safeParse({ name: 'Rings', slug: 'bad slug!' }).success).toBe(false);
  });
});
