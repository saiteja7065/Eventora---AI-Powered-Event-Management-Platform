import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

/**
 * Server-side Supabase client using the service key.
 * Only used to verify user access tokens — never expose this key to the browser.
 */
export const supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
});
