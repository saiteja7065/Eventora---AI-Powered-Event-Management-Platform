import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

/**
 * OAuth callback: exchanges the code for a session, then sends new users
 * to onboarding and returning users (with saved preferences) to the dashboard.
 */
export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');

    if (code) {
        const supabase = await createClient();
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error && data.session) {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
            let hasPreferences = false;

            try {
                const response = await fetch(`${apiUrl}/api/user/preferences`, {
                    headers: { Authorization: `Bearer ${data.session.access_token}` },
                    cache: 'no-store',
                });
                if (response.ok) {
                    const body = await response.json();
                    hasPreferences = Boolean(body.data);
                }
            } catch {
                // Backend unreachable: fall through to onboarding
            }

            const redirectPath = hasPreferences ? '/dashboard' : '/onboarding';
            const forwardedHost = request.headers.get('x-forwarded-host');
            const isLocalEnv = process.env.NODE_ENV === 'development';

            if (!isLocalEnv && forwardedHost) {
                return NextResponse.redirect(`https://${forwardedHost}${redirectPath}`);
            }
            return NextResponse.redirect(`${origin}${redirectPath}`);
        }

        if (error) {
            console.error('OAuth callback error:', error);
        }
    }

    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
}
