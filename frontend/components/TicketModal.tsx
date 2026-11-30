'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle, X } from 'lucide-react';
import type { TicketInfo } from '@/lib/api-client';
import { formatTimeRange } from '@/lib/utils';

interface TicketModalProps {
    open: boolean;
    onClose: () => void;
    ticket: TicketInfo;
    event: {
        title: string;
        startTime: string | Date;
        endTime: string | Date;
        city?: string;
        country?: string;
        address?: string | null;
        locationType?: string;
    };
    attendeeName?: string;
}

/** Full ticket with its QR code, shown at the venue entrance. */
export default function TicketModal({ open, onClose, ticket, event, attendeeName }: TicketModalProps) {
    const closeRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = previousOverflow;
        };
    }, [open, onClose]);

    if (!open) return null;

    const start = new Date(event.startTime);
    const dateLabel = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const place =
        event.locationType === 'virtual'
            ? 'Online'
            : [event.address, event.city && `${event.city}, ${event.country}`].filter(Boolean).join(', ');
    const checkedIn = ticket.status === 'USED';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-ink/60" onClick={onClose} aria-hidden="true" />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="ticket-title"
                className="relative w-full max-w-[400px] max-h-[95vh] overflow-y-auto overflow-x-hidden rounded-2xl bg-white"
            >
                <button
                    ref={closeRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close ticket"
                    className="absolute right-3 top-3 z-10 w-10 h-10 rounded-full bg-white/80 inline-flex items-center justify-center hover:bg-white"
                >
                    <X className="w-5 h-5" />
                </button>

                {/* Stub */}
                <div className="bg-marigold px-6 pt-6 pb-5 pr-14">
                    <p className="text-[15px] font-semibold">{dateLabel}</p>
                    <h2 id="ticket-title" className="mt-1 text-[22px] font-bold leading-tight">{event.title}</h2>
                    <p className="mt-1 text-[15px]">{formatTimeRange(event.startTime, event.endTime)}</p>
                    {place && <p className="text-[15px]">{place}</p>}
                </div>

                {/* Perforation */}
                <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-perforation">
                    <span className="absolute -left-[11px] -top-[11px] w-5 h-5 rounded-full bg-[#5E6273]" />
                    <span className="absolute -right-[11px] -top-[11px] w-5 h-5 rounded-full bg-[#5E6273]" />
                </div>

                <div className="px-6 pt-6 pb-7 text-center">
                    {checkedIn ? (
                        <div className="py-8">
                            <CheckCircle aria-hidden="true" className="w-14 h-14 mx-auto text-leaf" />
                            <p className="mt-3 text-xl font-bold text-leaf">Checked in</p>
                            {ticket.checkedInAt && (
                                <p className="mt-1 text-slate">
                                    {new Date(ticket.checkedInAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}
                                </p>
                            )}
                        </div>
                    ) : ticket.qrImage ? (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={ticket.qrImage}
                                alt={`QR code for ticket ${ticket.ticketNumber}`}
                                width={280}
                                height={280}
                                className="mx-auto w-[min(280px,70vw)] h-auto"
                            />
                            <p className="mt-2 text-sm text-slate">Show this at the entrance. Turn your screen brightness up if it doesn’t scan.</p>
                        </>
                    ) : (
                        <p className="py-8 text-slate">This ticket can’t be used.</p>
                    )}

                    <p className="mt-5 text-sm text-slate">Ticket number</p>
                    <p className="text-[24px] font-bold tabular tracking-wide">{ticket.ticketNumber}</p>
                    {attendeeName && <p className="mt-1 text-slate">{attendeeName}</p>}
                </div>
            </div>
        </div>
    );
}
