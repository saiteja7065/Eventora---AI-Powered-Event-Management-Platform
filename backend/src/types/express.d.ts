import type { User } from '@supabase/supabase-js';

declare global {
    namespace Express {
        interface Request {
            /** Set by authenticateUser / optionalAuth when a valid token is present */
            userId?: string;
            user?: User;
        }
    }
}

export {};
