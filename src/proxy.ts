import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { createServerClient } from '@supabase/ssr';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Refresh session on every request to ensure persistence
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseForRefresh = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // Refresh session
  await supabaseForRefresh.auth.getUser();

  // Only protect specific routes
  if (pathname !== '/dashboard' && !pathname.startsWith('/dashboard/') && 
      pathname !== '/onboarding' && !pathname.startsWith('/onboarding/')) {
    return response;
  }

  // Now get user for route protection
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }

    // Check if email is confirmed (using our custom confirmation)
    const emailProfile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { emailConfirmed: true },
    });

    if (!emailProfile?.emailConfirmed) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('confirm', 'required');
      return NextResponse.redirect(url);
    }

    try {
      const profile = await prisma.profile.findUnique({
        where: { id: user.id },
        select: { onboarded: true },
      });

      if (!profile?.onboarded) {
        const url = request.nextUrl.clone();
        url.pathname = '/onboarding';
        return NextResponse.redirect(url);
      }
    } catch (error) {
      console.error('Error checking profile:', error);
    }
  }

  if (pathname === '/onboarding' || pathname.startsWith('/onboarding/')) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }

    // Check if email is confirmed (using our custom confirmation)
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { emailConfirmed: true, onboarded: true },
    });

    if (!profile?.emailConfirmed) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('confirm', 'required');
      return NextResponse.redirect(url);
    }

    // If already onboarded, redirect to dashboard
    if (profile.onboarded) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
