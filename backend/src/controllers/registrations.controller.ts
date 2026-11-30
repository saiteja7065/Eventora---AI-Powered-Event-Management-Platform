import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { waitUntil } from '@vercel/functions';
import { issueTicket, presentTicket } from '../services/ticket.service.js';
import { sendRegistrationConfirmation, sendOrganizerNotification, sendCancellationConfirmation } from '../services/email.service.js';

/** Error with an HTTP status, thrown inside transactions to abort them. */
class HttpError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

/** Serializable transactions can abort under concurrent writes; retry a couple of times. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
    for (let i = 1; ; i++) {
        try {
            return await fn();
        } catch (error) {
            const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
            if (!conflict || i >= attempts) throw error;
        }
    }
}

function sendError(res: Response, error: unknown, fallback: string) {
    if (error instanceof HttpError) {
        return res.status(error.status).json({ success: false, error: error.message });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        return res.status(409).json({ success: false, error: 'Lots of people are registering right now. Please try again.' });
    }
    console.error(`❌ ${fallback}:`, error);
    return res.status(500).json({ success: false, error: fallback });
}

/**
 * POST /api/events/:id/register
 * Registers the user and issues their ticket in one serializable transaction,
 * so two people can't both take the last spot.
 */
export async function registerForEvent(req: Request, res: Response) {
    const eventId = req.params.id;
    const userId = req.userId!;

    try {
        const { registration, ticket, reactivated } = await withRetry(() =>
            prisma.$transaction(
                async (tx) => {
                    const event = await tx.event.findUnique({
                        where: { id: eventId },
                        select: { id: true, status: true, creatorId: true, capacity: true, ticketPrice: true, endTime: true },
                    });
                    if (!event) throw new HttpError(404, 'Event not found');
                    if (event.status !== 'PUBLISHED') throw new HttpError(400, 'This event isn’t open for registration');
                    if (event.endTime < new Date()) throw new HttpError(400, 'This event has already ended');
                    if (event.creatorId === userId) throw new HttpError(400, 'You can’t register for your own event');

                    const existing = await tx.registration.findUnique({
                        where: { eventId_userId: { eventId, userId } },
                    });
                    if (existing?.status === 'CONFIRMED') throw new HttpError(400, 'You’re already registered for this event');

                    if (event.capacity) {
                        const confirmed = await tx.registration.count({ where: { eventId, status: 'CONFIRMED' } });
                        if (confirmed >= event.capacity) throw new HttpError(400, 'This event is full');
                    }

                    const user = await tx.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
                    if (!user) throw new HttpError(401, 'Account not found. Sign in again.');

                    const registration = existing
                        ? await tx.registration.update({ where: { id: existing.id }, data: { status: 'CONFIRMED', registeredAt: new Date() } })
                        : await tx.registration.create({ data: { eventId, userId, status: 'CONFIRMED' } });

                    const ticket = await issueTicket(tx, {
                        eventId,
                        userId,
                        attendeeName: user.name,
                        attendeeEmail: user.email,
                        price: event.ticketPrice,
                    });

                    return { registration, ticket, reactivated: Boolean(existing) };
                },
                { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
            )
        );

        // Emails are sent in the background; they never block or fail the registration
        // waitUntil keeps a serverless function alive until the emails are sent
        waitUntil(notifyRegistration(eventId, userId, ticket.ticketNumber).catch((err) => console.error('Failed to send emails:', err)));

        res.status(reactivated ? 200 : 201).json({
            success: true,
            data: { ...registration, ticket: await presentTicket(ticket) },
            message: 'Successfully registered for event',
        });
    } catch (error) {
        sendError(res, error, 'Failed to register for event');
    }
}

async function notifyRegistration(eventId: string, userId: string, ticketNumber: string) {
    const [user, event] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
        prisma.event.findUnique({
            where: { id: eventId },
            include: {
                creator: { select: { name: true, email: true } },
                _count: { select: { registrations: { where: { status: 'CONFIRMED' } } } },
            },
        }),
    ]);
    if (!user || !event) return;

    const attendee = { name: user.name || 'Event attendee', email: user.email };
    const organizer = { name: event.creator.name || 'Event organizer', email: event.creator.email };

    await Promise.allSettled([
        sendRegistrationConfirmation(attendee, event, organizer, ticketNumber),
        sendOrganizerNotification(organizer, attendee, event, event._count.registrations),
    ]);
}

/**
 * DELETE /api/events/:id/register
 * Cancels the registration and its ticket.
 */
export async function cancelRegistration(req: Request, res: Response) {
    const eventId = req.params.id;
    const userId = req.userId!;

    try {
        await prisma.$transaction(async (tx) => {
            const registration = await tx.registration.findUnique({ where: { eventId_userId: { eventId, userId } } });
            if (!registration || registration.status === 'CANCELLED') throw new HttpError(404, 'Registration not found');

            await tx.registration.update({ where: { id: registration.id }, data: { status: 'CANCELLED' } });
            await tx.ticket.updateMany({ where: { eventId, userId, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
        });

        waitUntil(Promise.all([
            prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
            prisma.event.findUnique({ where: { id: eventId } }),
        ])
            .then(([user, event]) => {
                if (user && event) {
                    return sendCancellationConfirmation({ name: user.name || 'Event attendee', email: user.email }, event);
                }
            })
            .catch((err) => console.error('Failed to send cancellation email:', err)));

        res.status(200).json({ success: true, message: 'Registration cancelled successfully' });
    } catch (error) {
        sendError(res, error, 'Failed to cancel registration');
    }
}

/**
 * GET /api/events/:id/attendees
 * Organizer only. Includes each attendee's ticket and check-in status.
 */
export async function getEventAttendees(req: Request, res: Response) {
    const eventId = req.params.id;

    try {
        const event = await prisma.event.findUnique({ where: { id: eventId }, select: { creatorId: true } });
        if (!event) return res.status(404).json({ success: false, error: 'Event not found' });
        if (event.creatorId !== req.userId) {
            return res.status(403).json({ success: false, error: 'Only the event organizer can view attendees' });
        }

        const [registrations, tickets] = await Promise.all([
            prisma.registration.findMany({
                where: { eventId, status: 'CONFIRMED' },
                include: { user: { select: { id: true, name: true, email: true, avatar: true } } },
                orderBy: { registeredAt: 'asc' },
            }),
            prisma.ticket.findMany({
                where: { eventId, status: { in: ['ACTIVE', 'USED'] } },
                select: { userId: true, ticketNumber: true, status: true, checkedInAt: true },
            }),
        ]);

        const ticketByUser = new Map(tickets.map((t) => [t.userId, t]));
        const data = registrations.map((r) => {
            const t = ticketByUser.get(r.userId);
            return {
                ...r,
                ticket: t ? { ticketNumber: t.ticketNumber, status: t.status, checkedInAt: t.checkedInAt } : null,
            };
        });

        res.status(200).json({ success: true, data });
    } catch (error) {
        sendError(res, error, 'Failed to fetch attendees');
    }
}

/**
 * GET /api/events/my-registrations
 * The user's confirmed registrations, each with its ticket (QR included while usable).
 */
export async function getMyRegistrations(req: Request, res: Response) {
    const userId = req.userId!;

    try {
        const [registrations, tickets] = await Promise.all([
            prisma.registration.findMany({
                where: { userId, status: 'CONFIRMED' },
                include: {
                    event: {
                        select: {
                            id: true, title: true, description: true, coverImage: true, categories: true,
                            city: true, country: true, address: true, startTime: true, endTime: true,
                            timezone: true, ticketPrice: true, capacity: true, locationType: true, status: true,
                            creator: { select: { id: true, name: true } },
                        },
                    },
                },
                orderBy: { registeredAt: 'desc' },
            }),
            prisma.ticket.findMany({ where: { userId, status: { in: ['ACTIVE', 'USED'] } } }),
        ]);

        const ticketByEvent = new Map(tickets.map((t) => [t.eventId, t]));
        const data = await Promise.all(
            registrations
                .filter((r) => r.event)
                .map(async (r) => ({ ...r, ticket: await presentTicket(ticketByEvent.get(r.eventId)) }))
        );

        res.status(200).json({ success: true, data });
    } catch (error) {
        sendError(res, error, 'Failed to fetch registrations');
    }
}

/**
 * GET /api/events/:id/registration-status
 * Counts for everyone; the signed-in user's registration and ticket when present.
 */
export async function getRegistrationStatus(req: Request, res: Response) {
    const eventId = req.params.id;
    const userId = req.userId;

    try {
        const event = await prisma.event.findUnique({
            where: { id: eventId },
            include: { _count: { select: { registrations: { where: { status: 'CONFIRMED' } } } } },
        });
        if (!event) return res.status(404).json({ success: false, error: 'Event not found' });

        const confirmedCount = event._count.registrations;
        let isRegistered = false;
        let ticket = null;

        if (userId) {
            const registration = await prisma.registration.findUnique({ where: { eventId_userId: { eventId, userId } } });
            isRegistered = registration?.status === 'CONFIRMED';
            if (isRegistered) {
                const t = await prisma.ticket.findFirst({
                    where: { eventId, userId, status: { in: ['ACTIVE', 'USED'] } },
                    orderBy: { createdAt: 'desc' },
                });
                ticket = await presentTicket(t);
            }
        }

        res.status(200).json({
            success: true,
            data: {
                isRegistered,
                isFull: event.capacity ? confirmedCount >= event.capacity : false,
                confirmedCount,
                capacity: event.capacity,
                availableSpots: event.capacity ? event.capacity - confirmedCount : null,
                ticket,
            },
        });
    } catch (error) {
        sendError(res, error, 'Failed to fetch registration status');
    }
}
