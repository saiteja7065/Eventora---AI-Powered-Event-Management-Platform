import { Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { addDays, dayRange, daysBetween, DAY_MS, isValidTimeZone, localDayKey } from '../services/analytics.service.js';

/**
 * Organizer analytics.
 *   GET  /api/events/analytics?days=30&tz=Asia/Kolkata  — all of the organizer's events
 *   GET  /api/events/:id/analytics?tz=Asia/Kolkata      — one event (organizer only)
 *   POST /api/events/:id/view                           — count a page view (public)
 *
 * Days are calendar days in the organizer's time zone (`tz`, default UTC).
 */

const overviewQuerySchema = z.object({
    days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), 'days must be 7, 30 or 90').default(30),
    tz: z.string().optional(),
});

function timeZoneFrom(value: unknown): string {
    return isValidTimeZone(value) ? value : 'UTC';
}

/** Rows of { day: 'YYYY-MM-DD', n: bigint } → Map(day → number). */
function toDayMap(rows: Array<{ day: string; n: bigint | number }>): Map<string, number> {
    return new Map(rows.map((r) => [r.day, Number(r.n)]));
}

const sum = (values: Iterable<number>) => {
    let total = 0;
    for (const v of values) total += v;
    return total;
};

/** Registrations made per local day (whatever their status now), for the given events. */
function registrationsPerDay(eventIds: string[], tz: string, since: Date) {
    return prisma.$queryRaw<Array<{ day: string; n: bigint }>>`
        SELECT to_char(("registeredAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, count(*) AS n
        FROM registrations
        WHERE "eventId" IN (${Prisma.join(eventIds)}) AND "registeredAt" >= ${since}
        GROUP BY 1`;
}

/** Cancellations per local day (a cancelled registration's updatedAt is when it was cancelled). */
function cancellationsPerDay(eventIds: string[], tz: string, since: Date) {
    return prisma.$queryRaw<Array<{ day: string; n: bigint }>>`
        SELECT to_char(("updatedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, count(*) AS n
        FROM registrations
        WHERE "eventId" IN (${Prisma.join(eventIds)}) AND status = 'CANCELLED' AND "updatedAt" >= ${since}
        GROUP BY 1`;
}

/** Event page views per local day. */
function viewsPerDay(eventIds: string[], tz: string, since: Date) {
    return prisma.$queryRaw<Array<{ day: string; n: bigint }>>`
        SELECT to_char(("hour" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, sum(views) AS n
        FROM event_view_hours
        WHERE "eventId" IN (${Prisma.join(eventIds)}) AND "hour" >= ${since}
        GROUP BY 1`;
}

/** GET /api/events/analytics — totals, capacity, attendance and trends across the organizer's events. */
export async function getOrganizerAnalytics(req: Request, res: Response) {
    const parsed = overviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message ?? 'Invalid query' });
    }
    const { days } = parsed.data;
    const tz = timeZoneFrom(parsed.data.tz);

    try {
        const now = new Date();
        const today = localDayKey(now, tz);
        const periodStart = addDays(today, -(days - 1));
        const previousStart = addDays(periodStart, -days);
        const keys = dayRange(periodStart, today);
        // Generous lower bound for the SQL filters; exact day boundaries are applied to the keys
        const since = new Date(now.getTime() - (2 * days + 2) * DAY_MS);

        const events = await prisma.event.findMany({
            where: { creatorId: req.userId! },
            select: {
                id: true,
                title: true,
                startTime: true,
                endTime: true,
                capacity: true,
                status: true,
                categories: true,
                _count: { select: { registrations: { where: { status: 'CONFIRMED' } } } },
            },
        });

        const emptyDaily = keys.map((date) => ({ date, registrations: 0, cancellations: 0, views: 0 }));
        if (events.length === 0) {
            return res.json({
                success: true,
                data: {
                    timeZone: tz,
                    period: { days, from: periodStart, to: today },
                    totals: { events: 0, upcoming: 0, registered: 0, views: 0, checkedIn: 0, pastRegistered: 0, ticketValue: 0 },
                    current: { registrations: 0, cancellations: 0, views: 0 },
                    previous: { registrations: 0, cancellations: 0, views: 0 },
                    daily: emptyDaily,
                    categories: [],
                    upcoming: [],
                    past: [],
                },
            });
        }

        const ids = events.map((e) => e.id);

        const [regRows, cancelRows, viewRows, checkIns, value, totalViews, periodRegsByEvent] = await Promise.all([
            registrationsPerDay(ids, tz, since),
            cancellationsPerDay(ids, tz, since),
            viewsPerDay(ids, tz, since),
            prisma.ticket.groupBy({ by: ['eventId'], where: { eventId: { in: ids }, status: 'USED' }, _count: { _all: true } }),
            prisma.ticket.aggregate({ where: { eventId: { in: ids }, status: { in: ['ACTIVE', 'USED'] } }, _sum: { purchasePrice: true } }),
            prisma.eventViewHour.aggregate({ where: { eventId: { in: ids } }, _sum: { views: true } }),
            prisma.$queryRaw<Array<{ eventId: string; n: bigint }>>`
                SELECT "eventId", count(*) AS n
                FROM registrations
                WHERE "eventId" IN (${Prisma.join(ids)}) AND status = 'CONFIRMED' AND "registeredAt" >= ${since}
                  AND to_char(("registeredAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') >= ${periodStart}
                GROUP BY 1`,
        ]);

        const regs = toDayMap(regRows);
        const cancels = toDayMap(cancelRows);
        const views = toDayMap(viewRows);

        const daily = keys.map((date) => ({
            date,
            registrations: regs.get(date) ?? 0,
            cancellations: cancels.get(date) ?? 0,
            views: views.get(date) ?? 0,
        }));

        const previousKeys = dayRange(previousStart, addDays(periodStart, -1));
        const previous = {
            registrations: sum(previousKeys.map((k) => regs.get(k) ?? 0)),
            cancellations: sum(previousKeys.map((k) => cancels.get(k) ?? 0)),
            views: sum(previousKeys.map((k) => views.get(k) ?? 0)),
        };
        const current = {
            registrations: sum(daily.map((d) => d.registrations)),
            cancellations: sum(daily.map((d) => d.cancellations)),
            views: sum(daily.map((d) => d.views)),
        };

        // Registrations made this period (still confirmed), by category. An event in two
        // categories counts toward both.
        const byCategory = new Map<string, number>();
        const categoriesOf = new Map(events.map((e) => [e.id, e.categories]));
        for (const row of periodRegsByEvent) {
            for (const category of categoriesOf.get(row.eventId) ?? []) {
                byCategory.set(category, (byCategory.get(category) ?? 0) + Number(row.n));
            }
        }
        const categories = [...byCategory.entries()]
            .map(([category, registrations]) => ({ category, registrations }))
            .sort((a, b) => b.registrations - a.registrations);

        const checkedInBy = new Map(checkIns.map((c) => [c.eventId, c._count._all]));

        const upcoming = events
            .filter((e) => e.status === 'PUBLISHED' && e.startTime > now)
            .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
            .slice(0, 8)
            .map((e) => ({ id: e.id, title: e.title, startTime: e.startTime, capacity: e.capacity, registered: e._count.registrations }));

        const pastEvents = events
            .filter((e) => e.status !== 'DRAFT' && e.endTime < now)
            .sort((a, b) => b.endTime.getTime() - a.endTime.getTime());
        const past = pastEvents.slice(0, 10).map((e) => ({
            id: e.id,
            title: e.title,
            startTime: e.startTime,
            registered: e._count.registrations,
            checkedIn: checkedInBy.get(e.id) ?? 0,
        }));

        res.json({
            success: true,
            data: {
                timeZone: tz,
                period: { days, from: periodStart, to: today },
                totals: {
                    events: events.length,
                    upcoming: events.filter((e) => e.status === 'PUBLISHED' && e.startTime > now).length,
                    registered: sum(events.map((e) => e._count.registrations)),
                    views: totalViews._sum.views ?? 0,
                    // Show-up rate is measured over events that have ended
                    pastRegistered: sum(pastEvents.map((e) => e._count.registrations)),
                    checkedIn: sum(pastEvents.map((e) => checkedInBy.get(e.id) ?? 0)),
                    ticketValue: value._sum.purchasePrice ?? 0,
                },
                current,
                previous,
                daily,
                categories,
                upcoming,
                past,
            },
        });
    } catch (error) {
        console.error('❌ Analytics overview error:', error);
        res.status(500).json({ success: false, error: 'Couldn’t load analytics' });
    }
}

const MAX_TREND_DAYS = 180;

/** GET /api/events/:id/analytics — registrations over time, attendance and arrivals for one event. */
export async function getEventAnalytics(req: Request, res: Response) {
    const tz = timeZoneFrom(req.query.tz);

    try {
        const event = await prisma.event.findUnique({
            where: { id: req.params.id },
            select: {
                id: true, title: true, creatorId: true, status: true, capacity: true, ticketPrice: true,
                startTime: true, endTime: true, createdAt: true, city: true, country: true,
            },
        });
        if (!event) return res.status(404).json({ success: false, error: 'Event not found' });
        if (event.creatorId !== req.userId) {
            return res.status(403).json({ success: false, error: 'Only the event organizer can see its analytics' });
        }

        const now = new Date();
        const [registrations, tickets, value, viewRows, totalViews] = await Promise.all([
            prisma.registration.findMany({
                where: { eventId: event.id },
                select: { registeredAt: true, updatedAt: true, status: true },
            }),
            prisma.ticket.findMany({
                where: { eventId: event.id, status: 'USED', checkedInAt: { not: null } },
                select: { checkedInAt: true },
                orderBy: { checkedInAt: 'asc' },
            }),
            prisma.ticket.aggregate({ where: { eventId: event.id, status: { in: ['ACTIVE', 'USED'] } }, _sum: { purchasePrice: true } }),
            viewsPerDay([event.id], tz, new Date(0)),
            prisma.eventViewHour.aggregate({ where: { eventId: event.id }, _sum: { views: true } }),
        ]);

        // Daily trend: from the event's creation (or first registration) until today or the
        // event's end, whichever is earlier; at most the last MAX_TREND_DAYS days.
        let first = localDayKey(event.createdAt, tz);
        for (const r of registrations) {
            const key = localDayKey(r.registeredAt, tz);
            if (key < first) first = key;
        }
        const last = localDayKey(event.endTime < now ? event.endTime : now, tz);
        const end = last < first ? first : last;
        const start = daysBetween(first, end) >= MAX_TREND_DAYS ? addDays(end, -(MAX_TREND_DAYS - 1)) : first;

        // Net confirmed seats = registrations made − cancellations. Activity before `start`
        // becomes the opening total so the line still ends at today's real count.
        const made = new Map<string, number>();
        const cancelled = new Map<string, number>();
        let opening = 0;
        for (const r of registrations) {
            const madeKey = localDayKey(r.registeredAt, tz);
            if (madeKey < start) opening += 1;
            else made.set(madeKey, (made.get(madeKey) ?? 0) + 1);
            if (r.status === 'CANCELLED') {
                const cancelKey = localDayKey(r.updatedAt, tz);
                if (cancelKey < start) opening -= 1;
                else cancelled.set(cancelKey, (cancelled.get(cancelKey) ?? 0) + 1);
            }
        }
        const views = toDayMap(viewRows);
        let running = opening;
        const daily = dayRange(start, end).map((date) => {
            const registrationsMade = made.get(date) ?? 0;
            const cancellations = cancelled.get(date) ?? 0;
            running += registrationsMade - cancellations;
            return { date, registrations: registrationsMade, cancellations, total: running, views: views.get(date) ?? 0 };
        });

        // Arrivals: check-ins per 15 minutes (per hour if check-ins span more than a day)
        const times = tickets.map((t) => t.checkedInAt!.getTime());
        let arrivals: { at: string; count: number }[] = [];
        let bucketMinutes = 15;
        if (times.length > 0) {
            if (times[times.length - 1] - times[0] > DAY_MS) bucketMinutes = 60;
            const size = bucketMinutes * 60 * 1000;
            const firstBucket = Math.floor(times[0] / size) * size;
            const lastBucket = Math.floor(times[times.length - 1] / size) * size;
            const counts = new Map<number, number>();
            for (const t of times) {
                const b = Math.floor(t / size) * size;
                counts.set(b, (counts.get(b) ?? 0) + 1);
            }
            // Cap the number of buckets (very spread-out check-ins only show the busiest stretch)
            const from = Math.max(firstBucket, lastBucket - 96 * size);
            for (let b = from; b <= lastBucket; b += size) {
                arrivals.push({ at: new Date(b).toISOString(), count: counts.get(b) ?? 0 });
            }
        }

        const confirmed = registrations.filter((r) => r.status === 'CONFIRMED').length;

        res.json({
            success: true,
            data: {
                timeZone: tz,
                event: {
                    id: event.id, title: event.title, status: event.status, capacity: event.capacity,
                    ticketPrice: event.ticketPrice, startTime: event.startTime, endTime: event.endTime,
                    city: event.city, country: event.country,
                    hasStarted: event.startTime <= now, hasEnded: event.endTime < now,
                },
                totals: {
                    views: totalViews._sum.views ?? 0,
                    registered: confirmed,
                    cancelled: registrations.filter((r) => r.status === 'CANCELLED').length,
                    checkedIn: times.length,
                    ticketValue: value._sum.purchasePrice ?? 0,
                },
                daily,
                arrivals,
                bucketMinutes,
            },
        });
    } catch (error) {
        console.error('❌ Event analytics error:', error);
        res.status(500).json({ success: false, error: 'Couldn’t load analytics for this event' });
    }
}

/** POST /api/events/:id/view — count one page view (published events; the organizer's own visits don't count). */
export async function recordEventView(req: Request, res: Response) {
    try {
        const event = await prisma.event.findUnique({ where: { id: req.params.id }, select: { status: true, creatorId: true } });
        if (!event || event.status !== 'PUBLISHED' || event.creatorId === req.userId) {
            return res.status(204).end();
        }
        // Atomic increment of this hour's row (created on the first view of the hour)
        await prisma.$executeRaw`
            INSERT INTO event_view_hours ("eventId", "hour", views)
            VALUES (${req.params.id}, date_trunc('hour', now() AT TIME ZONE 'UTC'), 1)
            ON CONFLICT ("eventId", "hour") DO UPDATE SET views = event_view_hours.views + 1`;
        res.status(204).end();
    } catch (error) {
        console.error('❌ View tracking error:', error);
        res.status(204).end(); // never break the event page over a counter
    }
}
