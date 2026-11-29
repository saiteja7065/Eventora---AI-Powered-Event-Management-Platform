import { Request, Response, NextFunction } from 'express';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '../config/supabase';
import { prisma } from '../lib/prisma';

/**
 * Authentication middleware
 * Verifies the Supabase access token from the Authorization header.
 */

function getBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    return header.substring(7);
}

/** Make sure every authenticated Supabase user has a row in our users table. */
async function syncUser(user: User) {
    try {
        await prisma.user.upsert({
            where: { id: user.id },
            update: {},
            create: {
                id: user.id,
                email: user.email!,
                name: user.user_metadata?.name || user.email?.split('@')[0] || 'User',
            },
        });
    } catch (error) {
        // Don't block the request if the sync fails; log for debugging
        console.error('⚠️ Error syncing user to database:', error);
    }
}

/** Rejects the request with 401 unless a valid token is provided. */
export async function authenticateUser(req: Request, res: Response, next: NextFunction) {
    try {
        const token = getBearerToken(req);
        if (!token) {
            return res.status(401).json({ success: false, error: 'No authorization token provided' });
        }

        const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
        if (error || !user) {
            return res.status(401).json({ success: false, error: 'Invalid or expired token' });
        }

        await syncUser(user);

        req.userId = user.id;
        req.user = user;
        next();
    } catch (error) {
        console.error('❌ Auth middleware error:', error);
        res.status(401).json({ success: false, error: 'Authentication failed' });
    }
}

/** Attaches the user if a valid token is present, but never blocks the request. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
    try {
        const token = getBearerToken(req);
        if (token) {
            const { data: { user } } = await supabaseAdmin.auth.getUser(token);
            if (user) {
                req.userId = user.id;
                req.user = user;
            }
        }
    } catch {
        // Continue unauthenticated
    }
    next();
}
