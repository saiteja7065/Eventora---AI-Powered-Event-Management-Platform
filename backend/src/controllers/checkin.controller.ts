import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { parseScannedCode } from '../services/ticket.service.js';

/**
 * Venue check-in (organizer only).
 * Result codes the scanner UI understands:
 *   checked_in | already_checked_in | cancelled | wrong_event | not_found | invalid_code
 */

const checkInSchema = z.object({ code: z.string().trim().min(1).max(200) });

async function requireOrganizer(req: Request, res: Response) {
    const event = await prisma.event.findUnique({
        where: { id: req.params.id },
        select: { id: true, title: true, creatorId: true, capacity: true, startTime: true, endTime: true },
    });
    if (!event) {
        res.status(404).json({ success: false, error: 'Event not found' });
        return null;
    }
    if (event.creatorId !== req.userId) {
        res.status(403).json({ success: false, error: 'Only the event organizer can check people in' });
        return null;
    }
    return event;
}

/** POST /api/events/:id/check-in  { code: <scanned QR text or ticket number> } */
export async function checkInTicket(req: Request, res: Response) {
    const parsed = checkInSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, result: 'invalid_code', error: 'Scan a ticket or enter a ticket number' });
    }

    try {
        const event = await requireOrganizer(req, res);
        if (!event) return;

        const key = parseScannedCode(parsed.data.code);
        if (!key) {
            return res.status(400).json({ success: false, result: 'invalid_code', error: 'That isn’t an Eventora ticket' });
        }

        const where = 'token' in key ? { qrCode: key.token } : { ticketNumber: key.ticketNumber };
        const ticket = await prisma.ticket.findFirst({ where });

        if (!ticket) {
            return res.status(404).json({ success: false, result: 'not_found', error: 'No ticket matches this code' });
        }
        if (ticket.eventId !== event.id) {
            return res.status(409).json({ success: false, result: 'wrong_event', error: 'This ticket is for a different event' });
        }

        const attendee = { name: ticket.attendeeName, email: ticket.attendeeEmail, ticketNumber: ticket.ticketNumber };

        if (ticket.status === 'CANCELLED' || ticket.status === 'EXPIRED') {
            return res.status(409).json({ success: false, result: 'cancelled', error: 'This ticket was cancelled', attendee });
        }

        // Atomic: only one scan can move a ticket from ACTIVE to USED
        const checkedInAt = new Date();
        const updated = await prisma.ticket.updateMany({
            where: { id: ticket.id, status: 'ACTIVE' },
            data: { status: 'USED', checkedInAt },
        });

        if (updated.count === 0) {
            const current = await prisma.ticket.findUnique({ where: { id: ticket.id }, select: { checkedInAt: true } });
            return res.status(409).json({
                success: false,
                result: 'already_checked_in',
                error: 'Already checked in',
                attendee: { ...attendee, checkedInAt: current?.checkedInAt },
            });
        }

        res.status(200).json({ success: true, result: 'checked_in', attendee: { ...attendee, checkedInAt } });
    } catch (error) {
        console.error('❌ Check-in error:', error);
        res.status(500).json({ success: false, result: 'error', error: 'Check-in failed. Try again.' });
    }
}

/** GET /api/events/:id/check-in  Counts and the latest check-ins for the scanner page. */
export async function getCheckInSummary(req: Request, res: Response) {
    try {
        const event = await requireOrganizer(req, res);
        if (!event) return;

        const [registered, checkedIn, recent] = await Promise.all([
            prisma.registration.count({ where: { eventId: event.id, status: 'CONFIRMED' } }),
            prisma.ticket.count({ where: { eventId: event.id, status: 'USED' } }),
            prisma.ticket.findMany({
                where: { eventId: event.id, status: 'USED' },
                orderBy: { checkedInAt: 'desc' },
                take: 10,
                select: { attendeeName: true, ticketNumber: true, checkedInAt: true },
            }),
        ]);

        res.json({
            success: true,
            data: {
                event: { id: event.id, title: event.title, startTime: event.startTime, endTime: event.endTime },
                registered,
                checkedIn,
                recent,
            },
        });
    } catch (error) {
        console.error('❌ Check-in summary error:', error);
        res.status(500).json({ success: false, error: 'Couldn’t load check-in details' });
    }
}
