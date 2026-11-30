import { updateSession } from '@/lib/supabase/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/** Pages that require a signed-in user. */
const PROTECTED_ROUTES = [
    /^\/dashboard(\/|$)/,
    /^\/events\/create(\/|$)/,
    /^\/events\/[^/]+\/edit(\/|$)/,
    /^\/events\/[^/]+\/check-in(\/|$)/,
    /^\/events\/[^/]+\/analytics(\/|$)/,
    /^\/my-registrations(\/|$)/,
    /^\/onboarding(\/|$)/,
];

/** Pages signed-in users shouldn't see. */
const AUTH_PAGES = ['/login', '/register'];

export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const { supabaseResponse, user } = await updateSession(request);

    if (user && AUTH_PAGES.includes(pathname)) {
        return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (!user && PROTECTED_ROUTES.some((route) => route.test(pathname))) {
        return NextResponse.redirect(new URL('/login', request.url));
    }

    return supabaseResponse;
}

export const config = {
    // Only run on pages that need an auth decision; public event pages stay fast
    matcher: [
        '/dashboard/:path*',
        '/events/create',
        '/events/:id/edit',
        '/events/:id/check-in',
        '/events/:id/analytics',
        '/my-registrations/:path*',
        '/onboarding/:path*',
        '/login',
        '/register',
    ],
};
