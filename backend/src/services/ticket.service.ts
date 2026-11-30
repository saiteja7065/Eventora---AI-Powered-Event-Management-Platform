import { randomBytes } from 'crypto';
import QRCode from 'qrcode';
import type { Prisma, Ticket } from '@prisma/client';

/**
 * Tickets
 * - qrCode: a random, unguessable token (192 bits). The QR encodes it, so a
 *   ticket can't be forged by guessing.
 * - ticketNumber: short, human-readable fallback (EVT-7K2M-9QXD) for manual
 *   check-in. Uses an alphabet without look-alike characters (0/O, 1/I/L).
 */

const QR_PREFIX = 'eventora:ticket:';
const TICKET_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const TICKET_NUMBER_RE = /^EVT-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

export function generateTicketNumber(): string {
    const bytes = randomBytes(8);
    let s = '';
    for (const b of bytes) s += TICKET_ALPHABET[b % TICKET_ALPHABET.length];
    return `EVT-${s.slice(0, 4)}-${s.slice(4)}`;
}

export function generateQrToken(): string {
    return randomBytes(24).toString('base64url');
}

/** PNG data URL of the ticket's QR code (ink on white, for reliable scanning). */
export function qrImageFor(token: string): Promise<string> {
    return QRCode.toDataURL(QR_PREFIX + token, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 480,
        color: { dark: '#1C2033', light: '#FFFFFF' },
    });
}

/** Turn whatever the scanner (or a person) entered into a lookup key. */
export function parseScannedCode(raw: string): { token: string } | { ticketNumber: string } | null {
    const value = raw.trim();
    if (!value) return null;
    if (value.startsWith(QR_PREFIX)) return { token: value.slice(QR_PREFIX.length) };
    const upper = value.toUpperCase().replace(/\s+/g, '');
    if (TICKET_NUMBER_RE.test(upper)) return { ticketNumber: upper };
    if (/^EVT[2-9A-HJ-NP-Z]{8}$/.test(upper)) return { ticketNumber: `EVT-${upper.slice(3, 7)}-${upper.slice(7)}` };
    // Staff often type just the 8 characters printed after "EVT-"
    const bare = upper.replace(/-/g, '');
    if (/^[2-9A-HJ-NP-Z]{8}$/.test(bare)) return { ticketNumber: `EVT-${bare.slice(0, 4)}-${bare.slice(4)}` };
    if (/^[A-Za-z0-9_-]{32}$/.test(value)) return { token: value };
    return null;
}

/**
 * Create the ticket for a confirmed registration, or reactivate the user's
 * previous ticket for this event (with a fresh QR token, so an old screenshot
 * of a cancelled ticket stops working). Must run inside the registration
 * transaction.
 */
export async function issueTicket(
    tx: Prisma.TransactionClient,
    input: { eventId: string; userId: string; attendeeName: string; attendeeEmail: string; price: number }
): Promise<Ticket> {
    const existing = await tx.ticket.findFirst({
        where: { eventId: input.eventId, userId: input.userId },
        orderBy: { createdAt: 'desc' },
    });

    // Someone who already checked in keeps that ticket: re-registering after cancelling must
    // not erase their attendance or hand them a second code to get in with.
    if (existing && (existing.status === 'USED' || existing.status === 'ACTIVE')) {
        return existing;
    }

    // A cancelled ticket comes back with a new QR code, so the old code stays dead
    if (existing) {
        return tx.ticket.update({
            where: { id: existing.id },
            data: {
                status: 'ACTIVE',
                checkedInAt: null,
                qrCode: generateQrToken(),
                attendeeName: input.attendeeName,
                attendeeEmail: input.attendeeEmail,
                purchasePrice: input.price,
            },
        });
    }

    return tx.ticket.create({
        data: {
            eventId: input.eventId,
            userId: input.userId,
            qrCode: generateQrToken(),
            ticketNumber: generateTicketNumber(),
            status: 'ACTIVE',
            purchasePrice: input.price,
            attendeeName: input.attendeeName,
            attendeeEmail: input.attendeeEmail,
        },
    });
}

/** Ticket as shown to its owner. The QR image is only included while it can be used. */
export async function presentTicket(ticket: Ticket | null | undefined) {
    if (!ticket) return null;
    return {
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
        checkedInAt: ticket.checkedInAt,
        qrImage: ticket.status === 'ACTIVE' ? await qrImageFor(ticket.qrCode) : null,
    };
}
