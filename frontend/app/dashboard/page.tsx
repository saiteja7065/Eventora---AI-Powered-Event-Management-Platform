'use client';

import { useAuth } from '@/lib/auth-context';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AppHeader from '@/components/layout/AppHeader';
import DashboardTabs from '@/components/analytics/DashboardTabs';
import { deleteEvent, getMyEvents } from '@/lib/api-client';
import type { MyEvent } from '@/types/event';

type StatusFilter = 'all' | 'PUBLISHED' | 'DRAFT';

const STATUS_LABEL: Record<string, string> = {
    PUBLISHED: 'Published',
    DRAFT: 'Draft',
    CANCELLED: 'Cancelled',
    COMPLETED: 'Completed',
};

function formatDate(value: string | Date) {
    return new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTime(value: string | Date) {
    return new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export default function DashboardPage() {
    const { user } = useAuth();
    const [myEvents, setMyEvents] = useState<MyEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<StatusFilter>('all');
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        setError('');
        const result = await getMyEvents(filter === 'all' ? undefined : filter);
        if (result.success && result.data) setMyEvents(result.data);
        else setError(result.error || 'Couldn’t load your events.');
        setLoading(false);
    }, [user?.id, filter]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        load();
    }, [load]);

    const handleDelete = async (id: string) => {
        setDeletingId(id);
        const result = await deleteEvent(id);
        setDeletingId(null);
        setConfirmDeleteId(null);
        if (result.success) {
            setMyEvents((events) => events.filter((e) => e.id !== id));
        } else {
            setError(result.error || 'Couldn’t delete the event. Try again.');
        }
    };

    const upcoming = myEvents.filter((e) => e.stats.isUpcoming).length;
    const registrations = myEvents.reduce((sum, e) => sum + (e.stats.rsvps || 0), 0);
    const firstName = (user?.user_metadata?.name as string | undefined)?.split(' ')[0];

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">My events</h1>
                        <p className="mt-2 text-[17px] text-slate">
                            {firstName ? `Hi ${firstName}. ` : ''}Events you’re hosting and how registrations are going.
                        </p>
                    </div>
                    <Link href="/events/create" className="inline-flex items-center h-11 px-5 rounded-lg bg-marigold text-ink font-semibold hover:bg-[#E3952A]">
                        Create event
                    </Link>
                </div>

                <DashboardTabs />

                {/* Summary */}
                <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
                    <div>
                        <dt className="text-sm text-slate">Events</dt>
                        <dd className="text-[28px] font-bold tabular">{loading ? '–' : myEvents.length}</dd>
                    </div>
                    <div>
                        <dt className="text-sm text-slate">Upcoming</dt>
                        <dd className="text-[28px] font-bold tabular">{loading ? '–' : upcoming}</dd>
                    </div>
                    <div>
                        <dt className="text-sm text-slate">Registrations</dt>
                        <dd className="text-[28px] font-bold tabular">{loading ? '–' : registrations}</dd>
                    </div>
                </dl>

                {/* Status filter */}
                <div role="tablist" aria-label="Filter by status" className="mt-8 flex gap-1 border-b border-line">
                    {(['all', 'PUBLISHED', 'DRAFT'] as StatusFilter[]).map((status) => (
                        <button
                            key={status}
                            role="tab"
                            type="button"
                            aria-selected={filter === status}
                            onClick={() => setFilter(status)}
                            className={`px-4 h-11 -mb-px border-b-[3px] ${filter === status ? 'border-marigold font-semibold text-ink' : 'border-transparent text-slate hover:text-ink'}`}
                        >
                            {status === 'all' ? 'All' : STATUS_LABEL[status]}
                        </button>
                    ))}
                </div>

                {error && <p role="alert" className="mt-6 rounded-lg bg-red-50 text-danger px-4 py-3">{error}</p>}

                {loading ? (
                    <div className="flex items-center gap-3 py-16 text-slate">
                        <Loader2 className="w-5 h-5 animate-spin" /> Loading your events…
                    </div>
                ) : myEvents.length === 0 ? (
                    <div className="mt-6 rounded-xl border border-line bg-white p-12 text-center">
                        <h2 className="text-2xl font-bold mb-2">
                            {filter === 'all' ? 'You haven’t created an event yet' : `No ${STATUS_LABEL[filter].toLowerCase()} events`}
                        </h2>
                        <p className="text-slate mb-6">Describe your event in one sentence and Eventora drafts the rest.</p>
                        <Link href="/events/create" className="inline-flex items-center h-11 px-5 rounded-lg bg-marigold text-ink font-semibold hover:bg-[#E3952A]">
                            Create event
                        </Link>
                    </div>
                ) : (
                    <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-white">
                        <table className="w-full min-w-[760px] text-left">
                            <thead>
                                <tr className="border-b border-line text-sm text-slate">
                                    <th scope="col" className="font-medium px-5 py-3">Event</th>
                                    <th scope="col" className="font-medium px-5 py-3">Date</th>
                                    <th scope="col" className="font-medium px-5 py-3">Registrations</th>
                                    <th scope="col" className="font-medium px-5 py-3">Status</th>
                                    <th scope="col" className="font-medium px-5 py-3"><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {myEvents.map((event) => (
                                    <tr key={event.id} className="border-b border-line last:border-0 align-top">
                                        <td className="px-5 py-4">
                                            <Link href={`/events/${event.id}`} className="font-semibold text-ink hover:underline">{event.title}</Link>
                                            <p className="text-sm text-slate">{event.city}, {event.country}</p>
                                        </td>
                                        <td className="px-5 py-4 tabular">
                                            <p>{formatDate(event.startTime)}</p>
                                            <p className="text-sm text-slate">{formatTime(event.startTime)}{event.stats.isPast ? ', ended' : ''}</p>
                                        </td>
                                        <td className="px-5 py-4 tabular">
                                            {event.stats.rsvps}{event.capacity ? <span className="text-slate"> of {event.capacity}</span> : null}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span className={`inline-block text-sm rounded-full px-2.5 py-0.5 border ${event.status === 'PUBLISHED' ? 'border-green-200 bg-green-50 text-leaf' : 'border-line bg-mist text-slate'}`}>
                                                {STATUS_LABEL[event.status] ?? event.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3">
                                            {confirmDeleteId === event.id ? (
                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <span className="text-sm">Delete this event?</span>
                                                    <Button variant="danger" size="sm" onClick={() => handleDelete(event.id)} disabled={deletingId === event.id}>
                                                        {deletingId === event.id ? 'Deleting…' : 'Delete'}
                                                    </Button>
                                                    <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>Keep</Button>
                                                </div>
                                            ) : (
                                                <div className="flex justify-end gap-1">
                                                    <Link href={`/events/${event.id}/analytics`} className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold hover:bg-mist">Analytics</Link>
                                                    <Link href={`/events/${event.id}/check-in`} className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold hover:bg-mist">Check in</Link>
                                                    <Link href={`/events/${event.id}/edit`} className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold hover:bg-mist">Edit</Link>
                                                    <button type="button" onClick={() => setConfirmDeleteId(event.id)} className="inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold text-danger hover:bg-red-50">
                                                        Delete
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </main>
        </div>
    );
}
