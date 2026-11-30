'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle, Clock, Globe, Loader2, MapPin } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import AppHeader from '@/components/layout/AppHeader';
import { cancelRegistration, getMyRegistrations, type TicketInfo } from '@/lib/api-client';
import TicketModal from '@/components/TicketModal';
import { formatTimeRange } from '@/lib/utils';

interface RegistrationEvent {
    id: string;
    title: string;
    city: string;
    country: string;
    address?: string | null;
    startTime: string;
    endTime: string;
    locationType: string;
    ticketPrice: number;
}

interface Registration {
    id: string;
    registeredAt: string;
    event: RegistrationEvent;
    ticket: TicketInfo | null;
}

export default function MyTicketsPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();

    const [registrations, setRegistrations] = useState<Registration[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [openTicketId, setOpenTicketId] = useState<string | null>(null);
    const openRegistration = registrations.find((r) => r.id === openTicketId);

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            router.push('/login');
            return;
        }
        (async () => {
            setLoading(true);
            const result = await getMyRegistrations();
            if (result.success && result.data) {
                setRegistrations(result.data as Registration[]);
                setError('');
            } else {
                setError(result.error || 'Couldn’t load your tickets. Try again.');
            }
            setLoading(false);
        })();
    }, [user?.id, authLoading, router]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleCancel = async (eventId: string) => {
        setCancellingId(eventId);
        const result = await cancelRegistration(eventId);
        setCancellingId(null);
        setConfirmingId(null);
        if (result.success) {
            setRegistrations((prev) => prev.filter((r) => r.event.id !== eventId));
        } else {
            setError(result.error || 'Couldn’t cancel the registration. Try again.');
        }
    };

    const now = new Date();
    const upcoming = registrations
        .filter((r) => new Date(r.event.endTime) >= now)
        .sort((a, b) => +new Date(a.event.startTime) - +new Date(b.event.startTime));
    const past = registrations
        .filter((r) => new Date(r.event.endTime) < now)
        .sort((a, b) => +new Date(b.event.startTime) - +new Date(a.event.startTime));

    const renderTicket = (registration: Registration, isPast: boolean) => {
        const { event } = registration;
        const start = new Date(event.startTime);
        const place =
            event.locationType === 'virtual'
                ? 'Online'
                : [event.address, `${event.city}, ${event.country}`].filter(Boolean).join(', ');

        return (
            <li key={registration.id} className={`ticket ${isPast ? 'opacity-70' : ''}`}>
                <div className="ticket-stub">
                    <span className="text-[15px] font-semibold">{start.toLocaleDateString('en-US', { month: 'short' })}</span>
                    <span className="text-[38px] font-bold leading-none tabular tracking-tight">{start.getDate()}</span>
                    <span className="text-sm mt-1">{start.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                </div>
                <span aria-hidden="true" className="ticket-notch left-[82px] -top-[11px]" />
                <span aria-hidden="true" className="ticket-notch left-[82px] -bottom-[11px]" />

                <div className="ticket-body flex flex-col gap-1.5">
                    <h3 className="text-[19px] font-bold leading-snug">
                        <Link href={`/events/${event.id}`} className="hover:underline">{event.title}</Link>
                    </h3>
                    <p className="flex items-center gap-2 text-[15px] text-slate">
                        <Clock aria-hidden="true" className="w-4 h-4 shrink-0" />
                        {formatTimeRange(event.startTime, event.endTime)}
                    </p>
                    <p className="flex items-center gap-2 text-[15px] text-slate">
                        {event.locationType === 'virtual'
                            ? <Globe aria-hidden="true" className="w-4 h-4 shrink-0" />
                            : <MapPin aria-hidden="true" className="w-4 h-4 shrink-0" />}
                        <span className="truncate">{place}</span>
                    </p>
                    {registration.ticket && (
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate">
                            <span>Ticket <span className="font-semibold text-ink tabular">{registration.ticket.ticketNumber}</span></span>
                            {registration.ticket.status === 'USED' && (
                                <span className="inline-flex items-center gap-1 text-leaf font-semibold">
                                    <CheckCircle aria-hidden="true" className="w-4 h-4" /> Checked in
                                </span>
                            )}
                        </p>
                    )}

                    {!isPast && (
                        confirmingId === event.id ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span className="text-sm">Cancel this registration?</span>
                                <Button variant="danger" size="sm" onClick={() => handleCancel(event.id)} disabled={cancellingId === event.id}>
                                    {cancellingId === event.id ? 'Cancelling…' : 'Cancel registration'}
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>Keep my spot</Button>
                            </div>
                        ) : (
                            <div className="mt-2 flex flex-wrap gap-2">
                                {registration.ticket && (
                                    <Button size="sm" onClick={() => setOpenTicketId(registration.id)}>
                                        Show ticket
                                    </Button>
                                )}
                                <Link href={`/events/${event.id}`} className="inline-flex items-center h-9 px-3 rounded-lg border border-line text-sm font-semibold hover:bg-mist">
                                    View event
                                </Link>
                                <button type="button" onClick={() => setConfirmingId(event.id)} className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold text-danger hover:bg-red-50">
                                    Cancel registration
                                </button>
                            </div>
                        )
                    )}
                </div>
            </li>
        );
    };

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
                <h1 className="text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">My tickets</h1>
                <p className="mt-2 text-[17px] text-slate">Events you’ve registered for.</p>

                {error && <p role="alert" className="mt-6 rounded-lg bg-red-50 text-danger px-4 py-3">{error}</p>}

                {authLoading || loading ? (
                    <div className="flex items-center gap-3 py-16 text-slate">
                        <Loader2 className="w-5 h-5 animate-spin" /> Loading your tickets…
                    </div>
                ) : registrations.length === 0 ? (
                    <div className="mt-8 rounded-xl border border-line bg-white p-12 text-center">
                        <h2 className="text-2xl font-bold mb-2">No tickets yet</h2>
                        <p className="text-slate mb-6">When you register for an event, your ticket shows up here.</p>
                        <Link href="/events/discover" className="inline-flex items-center h-11 px-5 rounded-lg bg-ink text-white font-semibold hover:bg-[#2B3149]">
                            Browse events
                        </Link>
                    </div>
                ) : (
                    <>
                        <section className="mt-8">
                            <h2 className="text-xl font-bold mb-4">Upcoming <span className="text-slate font-normal tabular">({upcoming.length})</span></h2>
                            {upcoming.length === 0 ? (
                                <p className="text-slate">No upcoming events. <Link href="/events/discover" className="font-semibold text-ink underline underline-offset-2">Browse events</Link></p>
                            ) : (
                                <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr))]">
                                    {upcoming.map((r) => renderTicket(r, false))}
                                </ul>
                            )}
                        </section>

                        {past.length > 0 && (
                            <section className="mt-12">
                                <h2 className="text-xl font-bold mb-4">Past <span className="text-slate font-normal tabular">({past.length})</span></h2>
                                <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr))]">
                                    {past.map((r) => renderTicket(r, true))}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </main>

            {openRegistration?.ticket && (
                <TicketModal
                    open
                    onClose={() => setOpenTicketId(null)}
                    ticket={openRegistration.ticket}
                    event={openRegistration.event}
                    attendeeName={user?.user_metadata?.name}
                />
            )}
        </div>
    );
}
