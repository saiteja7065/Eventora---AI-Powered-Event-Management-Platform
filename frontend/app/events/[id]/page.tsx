'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Users, Globe, Share2, Loader2, CheckCircle, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AppHeader from '@/components/layout/AppHeader';
import { getEventById, recordEventView, registerForEvent, cancelRegistration, getRegistrationStatus, getEventAttendees } from '@/lib/api-client';
import type { Event } from '@/types/event';
import { useAuth } from '@/lib/auth-context';
import AttendeesModal from '@/components/AttendeesModal';
import TicketModal from '@/components/TicketModal';
import { getCategoryLabel } from '@/lib/categories';

export default function EventDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useAuth();
    const eventId = params.id as string;

    const [event, setEvent] = useState<Event | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Registration state
    const [registrationStatus, setRegistrationStatus] = useState<any>(null);
    const [isRegistering, setIsRegistering] = useState(false);
    const [registrationMessage, setRegistrationMessage] = useState('');
    const [confirmingCancel, setConfirmingCancel] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);
    const [showTicket, setShowTicket] = useState(false);

    // Attendees modal state
    const [showAttendeesModal, setShowAttendeesModal] = useState(false);
    const [attendees, setAttendees] = useState<any[]>([]);
    const [loadingAttendees, setLoadingAttendees] = useState(false);

    useEffect(() => {
        async function fetchEvent() {
            try {
                setLoading(true);
                const response = await getEventById(eventId);

                if (response.success && response.data) {
                    setEvent(response.data);
                    recordEventView(eventId);
                } else {
                    setError('Event not found');
                }
            } catch (err: any) {
                setError(err.message || 'Failed to load event');
            } finally {
                setLoading(false);
            }
        }

        async function fetchRegistrationStatus() {
            const response = await getRegistrationStatus(eventId);
            if (response.success && response.data) {
                setRegistrationStatus(response.data);
            }
        }

        if (eventId) {
            fetchEvent();
            fetchRegistrationStatus();
        }
    }, [eventId]);


    const handleShare = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2500);
        } catch {
            // Clipboard blocked: fall back to the system share sheet where available
            if (navigator.share && event) {
                navigator.share({ title: event.title, url: window.location.href }).catch(() => {});
            }
        }
    };

    const handleRegister = async () => {
        if (!user) {
            router.push('/login');
            return;
        }

        setIsRegistering(true);
        setRegistrationMessage('');

        const response = await registerForEvent(eventId);

        if (response.success) {
            setRegistrationMessage(response.message || 'Successfully registered!');
            // Refresh registration status
            const statusResponse = await getRegistrationStatus(eventId);
            if (statusResponse.success && statusResponse.data) {
                setRegistrationStatus(statusResponse.data);
            }
        } else {
            setRegistrationMessage(response.error || 'Failed to register');
        }

        setIsRegistering(false);

        // Clear message after 3 seconds
        setTimeout(() => setRegistrationMessage(''), 3000);
    };

    const handleCancelRegistration = async () => {

        setIsRegistering(true);
        setRegistrationMessage('');

        const response = await cancelRegistration(eventId);
        setConfirmingCancel(false);

        if (response.success) {
            setRegistrationMessage(response.message || 'Registration cancelled');
            // Refresh registration status
            const statusResponse = await getRegistrationStatus(eventId);
            if (statusResponse.success && statusResponse.data) {
                setRegistrationStatus(statusResponse.data);
            }
        } else {
            setRegistrationMessage(response.error || 'Failed to cancel registration');
        }

        setIsRegistering(false);

        // Clear message after 3 seconds
        setTimeout(() => setRegistrationMessage(''), 3000);
    };

    // Handle viewing attendees (organizer only)
    const handleViewAttendees = async () => {
        setLoadingAttendees(true);
        setShowAttendeesModal(true);

        const response = await getEventAttendees(eventId);

        if (response.success && response.data) {
            setAttendees(response.data);
        } else {
            console.error('Failed to fetch attendees:', response.error);
        }

        setLoadingAttendees(false);
    };

    // Loading state
    if (loading) {
        return (
            <div className="min-h-screen bg-page">
                <AppHeader />
                <div className="flex items-center justify-center py-32 text-slate gap-3">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    Loading event…
                </div>
            </div>
        );
    }

    // Error state
    if (error || !event) {
        return (
            <div className="min-h-screen bg-page">
                <AppHeader />
                <div className="max-w-md mx-auto mt-24 rounded-xl border border-line bg-white p-10 text-center">
                    <h1 className="text-2xl font-bold mb-2">Event not found</h1>
                    <p className="text-slate mb-6">It may have been removed, or the link is incorrect.</p>
                    <Button variant="outline" onClick={() => router.push('/events/discover')}>Browse events</Button>
                </div>
            </div>
        );
    }

    const start = new Date(event.startTime);
    const end = new Date(event.endTime);
    const sameDay = start.toDateString() === end.toDateString();
    const timeOf = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    const startDateLabel = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const endLabel = sameDay
        ? `until ${timeOf(end)}`
        : `to ${end.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${timeOf(end)}`;

    const isFree = event.ticketPrice === 0;
    const priceDisplay = isFree ? 'Free' : `₹${event.ticketPrice.toLocaleString('en-IN')}`;
    const isOrganizer = Boolean(user && event.creator && user.id === event.creator.id);
    const confirmed: number = registrationStatus?.confirmedCount ?? 0;
    const capacity: number | null = registrationStatus?.capacity ?? event.capacity ?? null;
    const spotsLeft = capacity ? Math.max(capacity - confirmed, 0) : null;
    const filledPercent = capacity ? Math.min(100, Math.round((confirmed / capacity) * 100)) : 0;
    const isSuccessMessage = /success|cancelled/i.test(registrationMessage);

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-7 pb-20">
                <Link href="/events/discover" className="inline-flex items-center gap-1.5 min-h-11 text-[15px] text-slate hover:text-ink">
                    <ArrowLeft aria-hidden="true" className="w-4 h-4" />
                    All events
                </Link>

                <div className="flex flex-wrap items-start gap-10 mt-3">
                    {/* Main column */}
                    <article className="flex-[999_1_560px] min-w-0">
                        <div className="relative aspect-[16/7] rounded-2xl overflow-hidden bg-mist">
                            {event.coverImage?.url && (
                                <Image
                                    src={event.coverImage.url}
                                    alt={event.coverImage.alt || event.title}
                                    fill
                                    sizes="(max-width: 1024px) 100vw, 760px"
                                    className="object-cover"
                                    priority
                                />
                            )}
                        </div>
                        {event.coverImage?.source === 'unsplash' && event.coverImage.photographer && (
                            <p className="mt-2 text-sm text-slate">
                                Photo by{' '}
                                {event.coverImage.photographerUrl ? (
                                    <a
                                        href={`${event.coverImage.photographerUrl}?utm_source=eventora&utm_medium=referral`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="underline underline-offset-2 hover:text-ink"
                                    >
                                        {event.coverImage.photographer}
                                    </a>
                                ) : (
                                    event.coverImage.photographer
                                )}{' '}
                                on{' '}
                                <a
                                    href="https://unsplash.com/?utm_source=eventora&utm_medium=referral"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline underline-offset-2 hover:text-ink"
                                >
                                    Unsplash
                                </a>
                            </p>
                        )}

                        <div className="flex flex-wrap gap-1.5 mt-7">
                            {event.categories.map((category) => (
                                <span key={category} className="text-[13px] text-slate border border-line bg-white rounded-full px-2.5 py-0.5">
                                    {getCategoryLabel(category)}
                                </span>
                            ))}
                        </div>
                        <h1 className="mt-3 text-[34px] sm:text-[46px] leading-[1.08] font-bold tracking-[-0.03em] max-w-[18ch]">{event.title}</h1>

                        {event.creator && (
                            <div className="flex items-center gap-3 mt-5">
                                <span aria-hidden="true" className="w-10 h-10 rounded-full bg-ink text-white inline-flex items-center justify-center font-semibold text-sm">
                                    {(event.creator.name || 'O').charAt(0).toUpperCase()}
                                </span>
                                <div>
                                    <p className="text-sm text-slate">Hosted by</p>
                                    <p className="font-semibold">{event.creator.name || 'Event organizer'}</p>
                                </div>
                            </div>
                        )}

                        <a href="#registration" className="lg:hidden mt-6 flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
                            <span className="font-semibold">{startDateLabel}, {timeOf(start)}</span>
                            <span className="inline-flex items-center h-10 px-4 rounded-lg bg-ink text-white text-sm font-semibold">{isOrganizer ? 'Manage' : registrationStatus?.isRegistered ? 'Your ticket' : 'Register'}</span>
                        </a>

                        <section className="mt-10 max-w-[68ch]">
                            <h2 className="text-[22px] font-bold mb-3">About this event</h2>
                            <p className="text-ink-soft whitespace-pre-wrap leading-relaxed">{event.description}</p>
                        </section>

                        <section className="mt-10 max-w-[68ch]">
                            <h2 className="text-[22px] font-bold mb-3">Location</h2>
                            {event.locationType === 'virtual' ? (
                                <p className="flex items-center gap-2"><Globe aria-hidden="true" className="w-4 h-4" /> Online event</p>
                            ) : (
                                <>
                                    {event.address && <p className="font-semibold">{event.address}</p>}
                                    <p className={event.address ? 'text-slate' : 'font-semibold'}>{event.city}, {event.country}</p>
                                    {event.locationType === 'hybrid' && <p className="text-slate mt-1">Also streamed online</p>}
                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([event.address, event.city, event.country].filter(Boolean).join(', '))}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-block mt-2 font-semibold underline underline-offset-2"
                                    >
                                        Open in Maps
                                    </a>
                                </>
                            )}
                        </section>
                    </article>

                    {/* Ticket panel */}
                    <aside id="registration" aria-label="Registration" className="scroll-mt-6 flex-[1_1_320px] max-w-[400px] lg:sticky lg:top-6">
                        <div className="relative bg-white border border-line rounded-2xl overflow-hidden">
                            <div className="bg-marigold px-6 py-[22px]">
                                <p className="text-[15px] font-semibold">{startDateLabel}</p>
                                <p className="text-[26px] font-bold leading-tight tracking-tight mt-0.5">{timeOf(start)}</p>
                                <p className="text-[15px] mt-0.5">{endLabel}</p>
                                {event.timezone && <p className="text-[13px] mt-1">{event.timezone.replace('_', ' ')} time</p>}
                            </div>

                            {/* Perforation */}
                            <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-perforation">
                                <span className="ticket-notch -left-[11px] -top-[11px]" />
                                <span className="ticket-notch -right-[11px] -top-[11px]" />
                            </div>

                            <div className="px-6 pt-[22px] pb-6 flex flex-col gap-4">
                                <div className="flex justify-between items-baseline">
                                    <span className="text-slate">Price</span>
                                    <span className={`text-[22px] font-bold ${isFree ? 'text-leaf' : 'text-ink'}`}>{priceDisplay}</span>
                                </div>

                                {capacity ? (
                                    <div>
                                        <div className="flex justify-between text-[15px]">
                                            <span className="text-slate">Spots</span>
                                            <span><strong className="tabular">{spotsLeft}</strong> of {capacity} left</span>
                                        </div>
                                        <div className="h-1.5 bg-mist rounded-full mt-2 overflow-hidden" aria-hidden="true">
                                            <div className="h-full bg-ink" style={{ width: `${filledPercent}%` }} />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex justify-between text-[15px]">
                                        <span className="text-slate">Registered</span>
                                        <span className="tabular">{confirmed}</span>
                                    </div>
                                )}

                                {registrationMessage && (
                                    <p role="status" className={`text-sm rounded-lg px-3 py-2 ${isSuccessMessage ? 'bg-green-50 text-leaf' : 'bg-red-50 text-danger'}`}>
                                        {registrationMessage}
                                    </p>
                                )}

                                {isOrganizer ? (
                                    <div className="flex flex-col gap-2.5">
                                        <Button onClick={() => router.push(`/events/${eventId}/check-in`)}>
                                            <ScanLine className="w-4 h-4" />
                                            Check in attendees
                                        </Button>
                                        <Button variant="outline" onClick={handleViewAttendees}>
                                            <Users className="w-4 h-4" />
                                            View attendees ({confirmed})
                                        </Button>
                                        <Button variant="outline" onClick={() => router.push(`/events/${eventId}/edit`)}>Edit event</Button>
                                    </div>
                                ) : registrationStatus?.isRegistered ? (
                                    <div className="flex flex-col gap-3">
                                        <p className="flex items-center gap-2 text-leaf font-bold text-lg">
                                            <CheckCircle aria-hidden="true" className="w-5 h-5" />
                                            {registrationStatus?.ticket?.status === 'USED' ? 'You’re checked in' : 'You’re registered'}
                                        </p>
                                        {registrationStatus?.ticket && (
                                            <>
                                                <p className="text-sm text-slate">
                                                    Ticket <span className="font-semibold text-ink tabular">{registrationStatus.ticket.ticketNumber}</span>
                                                </p>
                                                <Button size="lg" onClick={() => setShowTicket(true)}>Show ticket</Button>
                                            </>
                                        )}
                                        {confirmingCancel ? (
                                            <div className="rounded-lg border border-line p-3">
                                                <p className="text-sm mb-3">Cancel your registration? Your spot goes to someone else.</p>
                                                <div className="flex gap-2">
                                                    <Button variant="danger" size="sm" onClick={handleCancelRegistration} disabled={isRegistering}>
                                                        {isRegistering ? 'Cancelling…' : 'Cancel registration'}
                                                    </Button>
                                                    <Button variant="ghost" size="sm" onClick={() => setConfirmingCancel(false)}>Keep my spot</Button>
                                                </div>
                                            </div>
                                        ) : (
                                            <Button variant="outline" onClick={() => setConfirmingCancel(true)}>Cancel registration</Button>
                                        )}
                                    </div>
                                ) : registrationStatus?.isFull ? (
                                    <Button disabled>This event is full</Button>
                                ) : !user ? (
                                    <Button onClick={() => router.push('/login')}>Sign in to register</Button>
                                ) : (
                                    <Button size="lg" onClick={handleRegister} disabled={isRegistering}>
                                        {isRegistering ? <><Loader2 className="w-4 h-4 animate-spin" /> Registering…</> : 'Register'}
                                    </Button>
                                )}

                                {!isOrganizer && !registrationStatus?.isRegistered && !isFree && (
                                    <p className="text-sm text-slate">Online payment isn’t available yet. Registering reserves your spot.</p>
                                )}

                                <button type="button" onClick={handleShare} className="inline-flex items-center justify-center gap-2 h-10 text-sm font-semibold text-ink hover:underline">
                                    <Share2 aria-hidden="true" className="w-4 h-4" />
                                    {linkCopied ? 'Link copied' : 'Share event'}
                                </button>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>

            {registrationStatus?.ticket && (
                <TicketModal
                    open={showTicket}
                    onClose={() => setShowTicket(false)}
                    ticket={registrationStatus.ticket}
                    event={event}
                    attendeeName={user?.user_metadata?.name}
                />
            )}

            <AttendeesModal
                isOpen={showAttendeesModal}
                onClose={() => setShowAttendeesModal(false)}
                eventId={eventId}
                eventTitle={event?.title || ''}
                attendees={attendees}
                loading={loadingAttendees}
            />
        </div>
    );
}
