import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { UserProfile } from '@/lib/types';

function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  return { url, anonKey };
}

export function tryCreateAdminClient(): SupabaseClient | null {
  const { url } = getSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceRoleKey) {
    return null;
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function createAdminClient(): SupabaseClient {
  const client = tryCreateAdminClient();
  if (!client) {
    throw new Error('Server configuration error: SUPABASE_SERVICE_ROLE_KEY is required.');
  }
  return client;
}

export async function getOptionalUser(req: Request): Promise<{
  supabase: SupabaseClient;
  user: User | null;
}> {
  const { supabase, bearerToken } = await createSupabaseForRequest(req);
  const { data } = bearerToken
    ? await supabase.auth.getUser(bearerToken)
    : await supabase.auth.getUser();
  return { supabase, user: data?.user ?? null };
}

export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url || 'https://placeholder.supabase.co', anonKey || 'placeholder', {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is not permitted.
        }
      },
    },
  });
}

export async function createSupabaseForRequest(req: Request): Promise<{
  supabase: SupabaseClient;
  bearerToken: string | null;
}> {
  const { url, anonKey } = getSupabaseEnv();
  const authHeader = req.headers.get('Authorization') || req.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (bearerToken) {
    const client = createClient(url || 'https://placeholder.supabase.co', anonKey || 'placeholder', {
      global: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return { supabase: client, bearerToken };
  }

  const client = await createSupabaseServerClient();
  return { supabase: client, bearerToken: null };
}

export async function requireAuthenticatedUser(req: Request): Promise<{
  ok: true;
  supabase: SupabaseClient;
  user: User;
  profile: UserProfile | null;
} | {
  ok: false;
  status: 401 | 403;
  error: string;
}> {
  const { supabase, bearerToken } = await createSupabaseForRequest(req);
  const {
    data: { user },
    error,
  } = bearerToken ? await supabase.auth.getUser(bearerToken) : await supabase.auth.getUser();

  if (error || !user) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single<UserProfile>();

  if (profile && profile.is_active === false) {
    return { ok: false, status: 403, error: 'Account is suspended. Contact support.' };
  }

  return { ok: true, supabase, user, profile: profile ?? null };
}

export async function requireAdmin(req: Request): Promise<{
  ok: true;
  supabase: SupabaseClient;
  user: User;
  profile: UserProfile;
} | {
  ok: false;
  status: 401 | 403;
  error: string;
}> {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth;

  if (!auth.profile?.is_admin || auth.profile.is_active === false) {
    return { ok: false, status: 403, error: 'Forbidden: Administrator privileges required.' };
  }

  return {
    ok: true,
    supabase: auth.supabase,
    user: auth.user,
    profile: auth.profile,
  };
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  admin: { id: string; email?: string | null },
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { error } = await supabase.from('admin_audit_logs').insert({
      admin_id: admin.id,
      admin_email: admin.email || 'admin',
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
    });
    if (error) {
      console.error('[AUDIT_LOG_ERROR]', { action, entityType, entityId, message: error.message });
    }
  } catch (err) {
    console.error('[AUDIT_LOG_EXCEPTION]', err);
  }
}
