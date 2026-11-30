import { Request, Response, NextFunction } from 'express';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '../config/supabase.js';
import { prisma } from '../lib/prisma.js';

/**
 * Authentication middleware
 * Verifies the Supabase access token from the Authorization header.
 *
 * Verifying a token means a network call to Supabase Auth (~0.5-1s from far
 * regions), so verified tokens are cached briefly in memory. A revoked session
 * can therefore keep working for at most TOKEN_CACHE_MS.
 */

const TOKEN_CACHE_MS = 60_000;
const TOKEN_CACHE_MAX = 5_000;
const tokenCache = new Map<string, { user: User; expiresAt: number }>();

/** Users already present in our users table during this server run. */
const syncedUserIds = new Set<string>();

function getBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    return header.substring(7);
}

/** Seconds-since-epoch `exp` claim of a JWT, without verifying it (only used to bound the cache). */
function tokenExpiry(token: string): number | null {
    try {
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
        return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch {
        return null;
    }
}

async function verifyToken(token: string): Promise<User | null> {
    const now = Date.now();
    const cached = tokenCache.get(token);
    if (cached && cached.expiresAt > now) return cached.user;
    if (cached) tokenCache.delete(token);

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) return null;

    if (tokenCache.size >= TOKEN_CACHE_MAX) {
        for (const [key, value] of tokenCache) if (value.expiresAt <= now) tokenCache.delete(key);
        if (tokenCache.size >= TOKEN_CACHE_MAX) tokenCache.clear();
    }
    const exp = tokenExpiry(token);
    tokenCache.set(token, { user, expiresAt: Math.min(now + TOKEN_CACHE_MS, exp ?? Infinity) });
    return user;
}

/** Make sure every authenticated Supabase user has a row in our users table. */
async function syncUser(user: User) {
    if (syncedUserIds.has(user.id)) return;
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
        syncedUserIds.add(user.id);
    } catch (error) {
        // Don't block the request if the sync fails; it is retried on the next request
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

        const user = await verifyToken(token);
        if (!user) {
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
            const user = await verifyToken(token);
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
