import { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { trackImageDownload } from '../services/unsplash.service.js';
import { storeEventImage, removeEventImage, UploadError } from '../services/storage.service.js';
import { waitUntil } from '@vercel/functions';
import {
    createEventSchema,
    updateEventSchema,
    listEventsQuerySchema,
    myEventsQuerySchema,
    formatZodError,
} from '../validation/events.schema.js';

/**
 * Events Controller — CRUD for events
 */

/** Unsplash API guidelines: tell Unsplash when one of its photos is chosen. */
function notifyUnsplashIfUsed(cover?: { source: string; downloadUrl?: string }) {
    if (cover?.source === 'unsplash' && cover.downloadUrl) {
        waitUntil(trackImageDownload(cover.downloadUrl).catch(() => {}));
    }
}

/** Public-safe organizer fields (no email). */
const creatorSelect = { select: { id: true, name: true, avatar: true } } as const;

/**
 * POST /api/events/upload-image
 */
export async function uploadEventImage(req: Request, res: Response) {
    if (!req.file) {
        return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    try {
        const stored = await storeEventImage(req.file.buffer, req.userId!);
        res.status(200).json({
            success: true,
            data: { url: stored.url, size: req.file.size, mimetype: stored.type },
        });
    } catch (error) {
        if (error instanceof UploadError) {
            return res.status(400).json({ success: false, error: error.message });
        }
        console.error('❌ Image upload failed:', error);
        res.status(500).json({ success: false, error: 'Couldn’t upload the image. Try again.' });
    }
}

/**
 * POST /api/events
 */
export async function createEvent(req: Request, res: Response) {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: formatZodError(parsed.error) });
    }

    try {
        const { coordinates, ...data } = parsed.data;
        notifyUnsplashIfUsed(data.coverImage);
        const event = await prisma.event.create({
            data: {
                ...data,
                coordinates: coordinates ?? undefined,
                creatorId: req.userId!,
                status: 'PUBLISHED',
            },
        });

        res.status(201).json({ success: true, data: event });
    } catch (error) {
        console.error('❌ Error creating event:', error);
        res.status(500).json({ success: false, error: 'Failed to create event' });
    }
}

/**
 * GET /api/events
 * Public listing of published events with filtering, search and pagination.
 */
export async function getEvents(req: Request, res: Response) {
    const parsed = listEventsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: formatZodError(parsed.error) });
    }
    const q = parsed.data;

    try {
        const where: Prisma.EventWhereInput = { status: 'PUBLISHED' };

        if (q.search) {
            where.OR = [
                { title: { contains: q.search, mode: 'insensitive' } },
                { description: { contains: q.search, mode: 'insensitive' } },
            ];
        }
        if (q.categories && q.categories.length > 0) {
            where.categories = { hasSome: q.categories };
        }
        if (q.city) where.city = { contains: q.city, mode: 'insensitive' };
        if (q.country) where.country = { contains: q.country, mode: 'insensitive' };
        if (q.startDate || q.endDate) {
            where.startTime = {
                ...(q.startDate ? { gte: q.startDate } : {}),
                ...(q.endDate ? { lte: q.endDate } : {}),
            };
        }
        if (q.minPrice !== undefined || q.maxPrice !== undefined) {
            where.ticketPrice = {
                ...(q.minPrice !== undefined ? { gte: q.minPrice } : {}),
                ...(q.maxPrice !== undefined ? { lte: q.maxPrice } : {}),
            };
        }
        if (q.locationType) where.locationType = q.locationType;

        // Popularity = number of registrations (most first, whatever sortOrder says); soonest breaks ties
        const orderBy: Prisma.EventOrderByWithRelationInput[] =
            q.sortBy === 'price' ? [{ ticketPrice: q.sortOrder }]
                : q.sortBy === 'createdAt' ? [{ createdAt: q.sortOrder }]
                    : q.sortBy === 'popularity' ? [{ registrations: { _count: 'desc' } }, { startTime: 'asc' }]
                        : [{ startTime: q.sortOrder }];

        const [events, total] = await Promise.all([
            prisma.event.findMany({
                where,
                skip: (q.page - 1) * q.limit,
                take: q.limit,
                orderBy,
                select: {
                    id: true,
                    title: true,
                    description: true,
                    coverImage: true,
                    categories: true,
                    city: true,
                    country: true,
                    startTime: true,
                    endTime: true,
                    ticketPrice: true,
                    capacity: true,
                    locationType: true,
                    creator: creatorSelect,
                    _count: { select: { registrations: { where: { status: 'CONFIRMED' } } } },
                },
            }),
            prisma.event.count({ where }),
        ]);

        const eventsWithCounts = events.map(({ _count, ...event }) => ({
            ...event,
            registeredCount: _count.registrations,
        }));

        const totalPages = Math.ceil(total / q.limit);

        // Not CDN-cached: unpublished/deleted events and seat counts must update immediately
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).json({
            success: true,
            data: {
                events: eventsWithCounts,
                pagination: { page: q.page, limit: q.limit, total, totalPages, hasMore: q.page < totalPages },
            },
        });
    } catch (error) {
        console.error('❌ Error fetching events:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch events' });
    }
}

/**
 * GET /api/events/:id
 * Published events are public; drafts/cancelled events are only visible to their creator.
 */
export async function getEventById(req: Request, res: Response) {
    try {
        const event = await prisma.event.findUnique({
            where: { id: req.params.id },
            include: { creator: creatorSelect },
        });

        if (!event || (event.status !== 'PUBLISHED' && event.creatorId !== req.userId)) {
            return res.status(404).json({ success: false, error: 'Event not found' });
        }

        res.json({ success: true, data: event });
    } catch (error) {
        console.error('❌ Error fetching event:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch event' });
    }
}

/**
 * PATCH /api/events/:id
 */
export async function updateEvent(req: Request, res: Response) {
    const parsed = updateEventSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: formatZodError(parsed.error) });
    }

    try {
        const { id } = req.params;
        const existing = await prisma.event.findUnique({ where: { id } });

        if (!existing) {
            return res.status(404).json({ success: false, error: 'Event not found' });
        }
        if (existing.creatorId !== req.userId) {
            return res.status(403).json({ success: false, error: 'You are not authorized to update this event' });
        }

        const start = parsed.data.startTime ?? existing.startTime;
        const end = parsed.data.endTime ?? existing.endTime;
        if (end <= start) {
            return res.status(400).json({ success: false, error: 'endTime: End time must be after start time' });
        }

        const { coordinates, ...data } = parsed.data;
        if (data.coverImage && data.coverImage.url !== (existing.coverImage as { url?: string } | null)?.url) {
            notifyUnsplashIfUsed(data.coverImage);
        }
        const updatedEvent = await prisma.event.update({
            where: { id },
            data: {
                ...data,
                ...(coordinates !== undefined ? { coordinates: coordinates ?? undefined } : {}),
            },
        });

        // A replaced uploaded cover is no longer referenced anywhere
        const oldUrl = (existing.coverImage as { url?: string } | null)?.url;
        if (data.coverImage && oldUrl && data.coverImage.url !== oldUrl) {
            waitUntil(removeEventImage(oldUrl));
        }

        res.json({ success: true, data: updatedEvent });
    } catch (error) {
        console.error('❌ Error updating event:', error);
        res.status(500).json({ success: false, error: 'Failed to update event' });
    }
}

/**
 * DELETE /api/events/:id
 */
export async function deleteEvent(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const existing = await prisma.event.findUnique({ where: { id } });

        if (!existing) {
            return res.status(404).json({ success: false, error: 'Event not found' });
        }
        if (existing.creatorId !== req.userId) {
            return res.status(403).json({ success: false, error: 'You are not authorized to delete this event' });
        }

        await prisma.event.delete({ where: { id } });
        waitUntil(removeEventImage((existing.coverImage as { url?: string } | null)?.url));
        res.json({ success: true, message: 'Event deleted successfully' });
    } catch (error) {
        console.error('❌ Error deleting event:', error);
        res.status(500).json({ success: false, error: 'Failed to delete event' });
    }
}

/**
 * GET /api/events/my-events
 * Events created by the authenticated user.
 */
export async function getMyEvents(req: Request, res: Response) {
    const parsed = myEventsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: formatZodError(parsed.error) });
    }
    const { status, sortBy, sortOrder } = parsed.data;

    try {
        const events = await prisma.event.findMany({
            where: {
                creatorId: req.userId!,
                ...(status !== 'all' ? { status } : {}),
            },
            orderBy: { [sortBy]: sortOrder },
            select: {
                id: true,
                title: true,
                description: true,
                coverImage: true,
                categories: true,
                city: true,
                country: true,
                startTime: true,
                endTime: true,
                status: true,
                ticketPrice: true,
                capacity: true,
                locationType: true,
                createdAt: true,
                _count: { select: { registrations: { where: { status: 'CONFIRMED' } } } },
            },
        });

        const viewTotals = events.length
            ? await prisma.eventViewHour.groupBy({
                by: ['eventId'],
                where: { eventId: { in: events.map((e) => e.id) } },
                _sum: { views: true },
            })
            : [];
        const viewsBy = new Map(viewTotals.map((v) => [v.eventId, v._sum.views ?? 0]));

        const now = new Date();
        const eventsWithStats = events.map(({ _count, ...event }) => ({
            ...event,
            stats: {
                views: viewsBy.get(event.id) ?? 0,
                rsvps: _count.registrations,
                isUpcoming: event.startTime > now,
                isPast: event.endTime < now,
            },
        }));

        res.status(200).json({ success: true, data: eventsWithStats });
    } catch (error) {
        console.error('❌ Error fetching user events:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch your events' });
    }
}
