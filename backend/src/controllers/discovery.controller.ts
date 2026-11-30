import { Request, Response } from 'express';
import { z } from 'zod';
import { normalizeCategories, getCategoryLabel } from '@eventora/shared';
import { prisma } from '../lib/prisma.js';

/**
 * Discovery: trending events and personal recommendations.
 *   GET /api/events/trending?limit=8&city=Hyderabad   (public)
 *   GET /api/events/recommended?limit=6              (personal when signed in, popular otherwise)
 *
 * Both rank upcoming published events. "Activity" = confirmed registrations and page
 * views in the last 7 days; a registration weighs as much as 6 page views.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVITY_WINDOW_DAYS = 7;
const REGISTRATION_WEIGHT = 3;
const VIEW_WEIGHT = 0.5;

const cardSelect = {
    id: true,
    title: true,
    categories: true,
    city: true,
    country: true,
    startTime: true,
    endTime: true,
    ticketPrice: true,
    capacity: true,
    locationType: true,
    coverImage: true,
    creatorId: true,
    _count: { select: { registrations: { where: { status: 'CONFIRMED' as const } } } },
};

type Candidate = Awaited<ReturnType<typeof loadCandidates>>[number];

/** Upcoming/ongoing published events with their recent activity. */
async function loadCandidates(city?: string) {
    const now = new Date();
    const events = await prisma.event.findMany({
        where: {
            status: 'PUBLISHED',
            endTime: { gt: now },
            startTime: { lt: new Date(now.getTime() + 180 * DAY_MS) },
            ...(city
                ? { OR: [{ city: { equals: city, mode: 'insensitive' as const } }, { locationType: 'virtual' }] }
                : {}),
        },
        orderBy: { startTime: 'asc' },
        take: 300,
        select: cardSelect,
    });
    if (events.length === 0) return [];

    const ids = events.map((e) => e.id);
    const since = new Date(now.getTime() - ACTIVITY_WINDOW_DAYS * DAY_MS);
    const [recentRegs, recentViews] = await Promise.all([
        prisma.registration.groupBy({
            by: ['eventId'],
            where: { eventId: { in: ids }, status: 'CONFIRMED', registeredAt: { gte: since } },
            _count: { _all: true },
        }),
        prisma.eventViewHour.groupBy({
            by: ['eventId'],
            where: { eventId: { in: ids }, hour: { gte: since } },
            _sum: { views: true },
        }),
    ]);
    const regsBy = new Map(recentRegs.map((r) => [r.eventId, r._count._all]));
    const viewsBy = new Map(recentViews.map((v) => [v.eventId, v._sum.views ?? 0]));

    return events.map((e) => {
        const recentRegistrations = regsBy.get(e.id) ?? 0;
        const recentViewCount = viewsBy.get(e.id) ?? 0;
        return {
            ...e,
            registeredCount: e._count.registrations,
            recentRegistrations,
            recentViews: recentViewCount,
            activity: REGISTRATION_WEIGHT * recentRegistrations + VIEW_WEIGHT * recentViewCount,
            isFull: e.capacity !== null && e._count.registrations >= e.capacity,
        };
    });
}

/** What the client gets for each event (no internal fields). */
function toCard(e: Candidate, reasons?: string[]) {
    const { _count, creatorId, activity, isFull, recentRegistrations, recentViews, ...card } = e;
    void _count; void creatorId; void activity; void isFull;
    return { ...card, recentRegistrations, recentViews, ...(reasons ? { reasons } : {}) };
}

/** Most active first; ties go to the sooner event. */
function byActivity(a: Candidate, b: Candidate) {
    return b.activity - a.activity || a.startTime.getTime() - b.startTime.getTime();
}

const trendingQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(20).default(8),
    city: z.string().trim().max(100).optional(),
});

/**
 * GET /api/events/trending
 * Events with the most activity this week. If nothing has activity yet, the soonest
 * events are returned instead and `basis` says so, so the UI doesn't call them trending.
 */
export async function getTrendingEvents(req: Request, res: Response) {
    const parsed = trendingQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ success: false, error: 'Invalid query' });
    const { limit, city } = parsed.data;

    try {
        const candidates = await loadCandidates(city || undefined);
        const active = candidates.filter((e) => e.activity > 0).sort(byActivity);
        const basis = active.length > 0 ? 'activity' : 'upcoming';
        const events = (active.length > 0 ? active : candidates).slice(0, limit).map((e) => toCard(e));

        res.setHeader('Cache-Control', 'no-store');
        res.json({ success: true, data: { basis, windowDays: ACTIVITY_WINDOW_DAYS, events } });
    } catch (error) {
        console.error('❌ Trending error:', error);
        res.status(500).json({ success: false, error: 'Couldn’t load trending events' });
    }
}

const recommendedQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(20).default(6),
});

/** Read the saved city defensively (preferences JSON isn't validated on write). */
function savedCity(location: unknown): string | null {
    const city = (location as { city?: unknown } | null)?.city;
    return typeof city === 'string' && city.trim() ? city.trim() : null;
}

/**
 * GET /api/events/recommended
 * Signed-in users with interests, a city or past registrations get events scored on:
 *   +4 matches an interest (+1 per extra matching category)
 *   +2 shares a category with events they registered for before
 *   +3 in their city (in person or hybrid), +1 online (attendable from anywhere)
 *   +0…3 recent activity, +1 starts within 14 days
 * Events they host, are already registered for, or that are full are left out.
 * Everyone else, and anyone nothing fits yet, gets the most popular upcoming events
 * (`basis: 'popular'`).
 */
export async function getRecommendedEvents(req: Request, res: Response) {
    const parsed = recommendedQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ success: false, error: 'Invalid query' });
    const { limit } = parsed.data;

    try {
        const userId = req.userId;
        const [candidates, preferences, history] = await Promise.all([
            loadCandidates(),
            userId ? prisma.userPreferences.findUnique({ where: { userId }, select: { interests: true, location: true } }) : null,
            userId
                ? prisma.registration.findMany({
                    where: { userId },
                    select: { eventId: true, status: true, event: { select: { categories: true } } },
                })
                : [],
        ]);

        const interests = new Set<string>(normalizeCategories(preferences?.interests ?? []));
        const city = savedCity(preferences?.location);
        const pastCategories = new Set<string>();
        const registeredIds = new Set<string>();
        for (const r of history) {
            for (const c of r.event.categories) pastCategories.add(c);
            if (r.status === 'CONFIRMED') registeredIds.add(r.eventId);
        }

        const pool = candidates.filter((e) => !e.isFull && e.creatorId !== userId && !registeredIds.has(e.id));
        const personal = interests.size > 0 || city !== null || pastCategories.size > 0;

        const popular = () => ({ basis: 'popular' as const, events: [...pool].sort(byActivity).slice(0, limit).map((e) => toCard(e)) });
        if (!personal) return res.json({ success: true, data: popular() });

        const now = Date.now();
        const scored = pool.map((e) => {
            const reasons: string[] = [];
            let score = 0;
            let personalScore = 0;

            const matching = e.categories.filter((c) => interests.has(c));
            if (matching.length > 0) {
                const points = 4 + (matching.length - 1);
                score += points;
                personalScore += points;
                reasons.push(`Matches your interest in ${getCategoryLabel(matching[0])}`);
            }
            if (e.categories.some((c) => pastCategories.has(c))) {
                score += 2;
                personalScore += 2;
                if (matching.length === 0) reasons.push('Like events you’ve registered for');
            }
            if (city && e.locationType !== 'virtual' && e.city.toLowerCase() === city.toLowerCase()) {
                score += 3;
                personalScore += 3;
                reasons.push(`In ${e.city}`);
            } else if (e.locationType === 'virtual') {
                score += 1;
                reasons.push('Online');
            }
            if (e.activity > 0) {
                score += Math.min(3, Math.log2(1 + e.activity));
                if (e.recentRegistrations > 0) reasons.push('Popular this week');
            }
            if (e.startTime.getTime() - now < 14 * DAY_MS) score += 1;

            return { e, score, personalScore, reasons: reasons.slice(0, 2) };
        });

        // Only events that fit something about the person; popularity alone isn't a recommendation
        const events = scored
            .filter((s) => s.personalScore > 0)
            .sort((a, b) => b.score - a.score || a.e.startTime.getTime() - b.e.startTime.getTime())
            .slice(0, limit)
            .map((s) => toCard(s.e, s.reasons));

        // Nothing fits them yet (e.g. one registration in a category with no other events)
        res.json({ success: true, data: events.length > 0 ? { basis: 'personal', events } : popular() });
    } catch (error) {
        console.error('❌ Recommendations error:', error);
        res.status(500).json({ success: false, error: 'Couldn’t load recommendations' });
    }
}
