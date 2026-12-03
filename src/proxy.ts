import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

function buildCspHeader(): string {
  const isDev = process.env.NODE_ENV === 'development';
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' blob: data: https://*.supabase.co https://images.unsplash.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "media-src 'self' https://*.supabase.co",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ];
  return directives.join('; ');
}

function applySecurityHeaders(response: NextResponse, noStore = false): NextResponse {
  response.headers.set('Content-Security-Policy', buildCspHeader());
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), browsing-topics=()');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (noStore) {
    response.headers.set('Cache-Control', 'no-store, max-age=0');
  }
  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
  return response;
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isPrivateRoute = isAdminRoute || pathname.startsWith('/account') || pathname.startsWith('/api/admin');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isAdminRoute) {
      const loginUrl = new URL('/login?next=/admin', request.url);
      return applySecurityHeaders(NextResponse.redirect(loginUrl), true);
    }
    return applySecurityHeaders(response, isPrivateRoute);
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (isAdminRoute) {
      if (!user) {
        const loginUrl = new URL(`/login?next=${encodeURIComponent(pathname)}`, request.url);
        return applySecurityHeaders(NextResponse.redirect(loginUrl), true);
      }

      const { data: profile } = await supabase
        .from('users')
        .select('is_admin, is_active')
        .eq('id', user.id)
        .single();

      if (!profile?.is_admin || profile.is_active === false) {
        return applySecurityHeaders(NextResponse.redirect(new URL('/', request.url)), true);
      }
    }
  } catch {
    // Fail closed for protected admin pages; fail open for public browsing
    if (isAdminRoute) {
      const loginUrl = new URL('/login?next=/admin', request.url);
      return applySecurityHeaders(NextResponse.redirect(loginUrl), true);
    }
  }

  return applySecurityHeaders(response, isPrivateRoute);
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
