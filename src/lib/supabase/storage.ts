import { supabase } from './client';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadImage(
  file: File,
  purpose: 'product-asset' | 'store-asset' | 'payment-proof' = 'product-asset',
  accessToken?: string
): Promise<{ url?: string; error?: string }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    return { error: 'Only JPEG, PNG, and WebP images are allowed.' };
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return { error: 'Image size must be under 5 MB.' };
  }

  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', purpose);

    const headers: HeadersInit = {};
    let token = accessToken;
    if (!token) {
      const { data: { session } } = await supabase.auth.getSession();
      token = session?.access_token;
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers,
      body: formData,
    });

    const json = await res.json();
    if (!res.ok) {
      return { error: json.error || 'Upload failed' };
    }
    return { url: json.url };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upload failed';
    return { error: message };
  }
}
