import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
    /** Length of the window in milliseconds */
    windowMs: number;
    /** Max requests per key per window */
    max: number;
}

/**
 * Simple in-memory fixed-window rate limiter.
 * Keys by authenticated user id (falls back to IP), so place it after auth middleware.
 * Fine for a single server instance; use Redis if the API is scaled horizontally.
 */
export function rateLimit({ windowMs, max }: RateLimitOptions) {
    const hits = new Map<string, { count: number; resetAt: number }>();

    return (req: Request, res: Response, next: NextFunction) => {
        const now = Date.now();
        const key = req.userId ?? req.ip ?? 'anonymous';

        // Occasionally drop expired entries so the map doesn't grow forever
        if (hits.size > 10_000) {
            for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
        }

        const entry = hits.get(key);
        if (!entry || entry.resetAt <= now) {
            hits.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }

        if (entry.count >= max) {
            const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
            res.setHeader('Retry-After', retryAfterSec);
            return res.status(429).json({
                success: false,
                error: `Too many requests. Please try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
            });
        }

        entry.count++;
        next();
    };
}
