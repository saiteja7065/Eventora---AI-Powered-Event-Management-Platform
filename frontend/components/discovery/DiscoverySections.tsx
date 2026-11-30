'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import EventCard from '@/components/EventCard';
import {
    getRecommendedEvents, getTrendingEvents,
    type DiscoveryEvent, type RecommendedResponse, type TrendingResponse,
} from '@/lib/api-client';

function activityNote(e: DiscoveryEvent): string | undefined {
    if (e.recentRegistrations > 0) return `${e.recentRegistrations} registered this week`;
    if (e.recentViews > 0) return `${e.recentViews} ${e.recentViews === 1 ? 'view' : 'views'} this week`;
    return undefined;
}

/** Horizontally scrolling row of tickets with previous/next buttons. */
function Carousel({ label, events, noteFor }: { label: string; events: DiscoveryEvent[]; noteFor: (e: DiscoveryEvent) => string | undefined }) {
    const trackRef = useRef<HTMLUListElement>(null);
    const [edges, setEdges] = useState({ start: true, end: true });

    const updateEdges = useCallback(() => {
        const el = trackRef.current;
        if (!el) return;
        setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    }, []);

    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;
        const frame = requestAnimationFrame(updateEdges);
        const observer = new ResizeObserver(updateEdges);
        observer.observe(el);
        return () => { cancelAnimationFrame(frame); observer.disconnect(); };
    }, [updateEdges, events.length]);

    const scrollBy = (direction: 1 | -1) => {
        const el = trackRef.current;
        if (!el) return;
        el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: 'smooth' });
    };

    return (
        <div className="relative">
            <ul
                ref={trackRef}
                onScroll={updateEdges}
                aria-label={label}
                className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 -mx-1 px-1 [scrollbar-width:thin]"
            >
                {events.map((event) => (
                    <li key={event.id} className="snap-start shrink-0 w-[min(86vw,480px)]">
                        <EventCard event={event} note={noteFor(event)} />
                    </li>
                ))}
            </ul>
            {!(edges.start && edges.end) && (
                <div className="hidden sm:flex absolute -top-14 right-0 gap-2">
                    <button
                        type="button"
                        aria-label={`Previous ${label.toLowerCase()}`}
                        onClick={() => scrollBy(-1)}
                        disabled={edges.start}
                        className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-line bg-white hover:bg-mist disabled:opacity-40 disabled:hover:bg-white"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                        type="button"
                        aria-label={`Next ${label.toLowerCase()}`}
                        onClick={() => scrollBy(1)}
                        disabled={edges.end}
                        className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-line bg-white hover:bg-mist disabled:opacity-40 disabled:hover:bg-white"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}

/**
 * "Picked for you" (signed in) and "Trending this week" rows for the Discover page.
 * Both hide themselves when there's nothing worth showing.
 */
export default function DiscoverySections({ signedIn, city }: { signedIn: boolean; city: string }) {
    const [trending, setTrending] = useState<TrendingResponse | null>(null);
    const [recommended, setRecommended] = useState<RecommendedResponse | null>(null);

    useEffect(() => {
        let cancelled = false;
        getTrendingEvents(city || undefined).then((r) => { if (!cancelled && r.success && r.data) setTrending(r.data); });
        return () => { cancelled = true; };
    }, [city]);

    useEffect(() => {
        if (!signedIn) return;
        let cancelled = false;
        getRecommendedEvents().then((r) => { if (!cancelled && r.success && r.data) setRecommended(r.data); });
        return () => { cancelled = true; };
    }, [signedIn]);

    const showRecommended = signedIn && recommended && recommended.events.length > 0;
    const showTrending = trending && trending.events.length > 0;
    if (!showRecommended && !showTrending) return null;

    return (
        <div className="space-y-12 mb-12">
            {showRecommended && (
                <section aria-labelledby="picked-for-you">
                    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                        <div>
                            <h2 id="picked-for-you" className="text-2xl font-bold">
                                {recommended.basis === 'personal' ? 'Picked for you' : 'Worth a look'}
                            </h2>
                            <p className="text-slate mt-1">
                                {recommended.basis === 'personal'
                                    ? 'Based on your interests, your city and events you’ve registered for.'
                                    : 'Popular and upcoming events. Choose your interests and we’ll pick events for you.'}
                            </p>
                        </div>
                        {recommended.basis === 'popular' ? (
                            <Link href="/onboarding" className="inline-flex items-center h-10 px-4 rounded-lg border border-line bg-white font-semibold hover:bg-mist">
                                Choose your interests
                            </Link>
                        ) : (
                            <Link href="/onboarding" className="text-sm font-semibold text-ink hover:underline">Update interests</Link>
                        )}
                    </div>
                    <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr))]">
                        {recommended.events.map((event) => (
                            <li key={event.id}>
                                <EventCard event={event} note={event.reasons?.join(' · ') || activityNote(event)} />
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {showTrending && (
                <section aria-labelledby="trending">
                    <div className="mb-5 pr-28">
                        <h2 id="trending" className="text-2xl font-bold">
                            {trending.basis === 'activity' ? 'Trending this week' : 'Coming up soon'}
                            {city && <span className="text-slate font-normal"> in {city}</span>}
                        </h2>
                        <p className="text-slate mt-1">
                            {trending.basis === 'activity'
                                ? `Most registrations and views in the last ${trending.windowDays} days.`
                                : 'The next events on the calendar.'}
                        </p>
                    </div>
                    <Carousel
                        label={trending.basis === 'activity' ? 'Trending events' : 'Upcoming events'}
                        events={trending.events}
                        noteFor={activityNote}
                    />
                </section>
            )}
        </div>
    );
}
