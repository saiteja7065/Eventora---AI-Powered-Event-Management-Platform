'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EventCard from '@/components/EventCard';
import { getEvents, getUserPreferences, GetEventsParams } from '@/lib/api-client';
import AppHeader from '@/components/layout/AppHeader';
import { useAuth } from '@/lib/auth-context';
import { CATEGORIES } from '@/lib/categories';
import DiscoverySections from '@/components/discovery/DiscoverySections';

type SortOption = 'date_asc' | 'date_desc' | 'price_asc' | 'price_desc' | 'newest' | 'popular';

const SORT_PARAMS: Record<SortOption, Pick<GetEventsParams, 'sortBy' | 'sortOrder'>> = {
    date_asc: { sortBy: 'date', sortOrder: 'asc' },
    date_desc: { sortBy: 'date', sortOrder: 'desc' },
    price_asc: { sortBy: 'price', sortOrder: 'asc' },
    price_desc: { sortBy: 'price', sortOrder: 'desc' },
    newest: { sortBy: 'createdAt', sortOrder: 'desc' },
    popular: { sortBy: 'popularity', sortOrder: 'desc' },
};

/** Convert the date filter into an ISO start/end range (local time). */
function getDateRange(filter: string, custom: { start: string; end: string }): { startDate?: string; endDate?: string } {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOf = (days: number) => new Date(startOfToday.getTime() + days * 24 * 60 * 60 * 1000 - 1);

    switch (filter) {
        case 'today':
            return { startDate: startOfToday.toISOString(), endDate: endOf(1).toISOString() };
        case 'week':
            return { startDate: startOfToday.toISOString(), endDate: endOf(7).toISOString() };
        case 'month':
            return { startDate: startOfToday.toISOString(), endDate: endOf(30).toISOString() };
        case 'custom':
            return {
                startDate: custom.start ? new Date(`${custom.start}T00:00:00`).toISOString() : undefined,
                endDate: custom.end ? new Date(`${custom.end}T23:59:59.999`).toISOString() : undefined,
            };
        default:
            return {};
    }
}




const selectClass =
    'h-11 w-full rounded-lg border border-line bg-white px-3 text-ink focus:outline-none focus:border-ink';

export default function DiscoverPage() {
    const { user } = useAuth();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [events, setEvents] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Filters
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('');
    const [city, setCity] = useState('');
    const [cityDraft, setCityDraft] = useState('');
    const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
    const [locationType, setLocationType] = useState<'physical' | 'virtual' | 'hybrid' | ''>('');
    const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
    const [customDateRange, setCustomDateRange] = useState({ start: '', end: '' });
    const [sortBy, setSortBy] = useState<SortOption>('date_asc');

    // Pagination
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 0, hasMore: false });

    // Start in the user's saved city, if they set one during onboarding
    useEffect(() => {
        if (!user) return;
        getUserPreferences().then((res) => {
            const savedCity = res.data?.location?.city;
            if (savedCity) {
                setCity((current) => current || savedCity);
                setCityDraft((current) => current || savedCity);
            }
        });
    }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Debounce search
    const [searchDebounce, setSearchDebounce] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchDebounce(search);
            setPage(1);
        }, 400);
        return () => clearTimeout(timer);
    }, [search]);

    const fetchEvents = useCallback(async () => {
        setLoading(true);
        setError('');

        const params: GetEventsParams = {
            page,
            limit: 12,
            search: searchDebounce || undefined,
            categories: category ? [category] : undefined,
            city: city || undefined,
            locationType: locationType || undefined,
            ...SORT_PARAMS[sortBy],
            ...getDateRange(dateFilter, customDateRange),
        };
        if (priceFilter === 'free') params.maxPrice = 0;
        if (priceFilter === 'paid') params.minPrice = 0.01;

        const result = await getEvents(params);
        if (result.success && result.data) {
            setEvents(result.data.events);
            setPagination(result.data.pagination);
        } else {
            setError(result.error || 'Couldn’t load events. Check your connection and try again.');
        }
        setLoading(false);
    }, [page, searchDebounce, category, city, priceFilter, locationType, sortBy, dateFilter, customDateRange]);

    useEffect(() => {
        fetchEvents();
    }, [fetchEvents]);

    const hasActiveFilters =
        Boolean(search || category || city || locationType) || priceFilter !== 'all' || dateFilter !== 'all';

    const clearFilters = () => {
        setSearch('');
        setCategory('');
        setCity('');
        setCityDraft('');
        setPriceFilter('all');
        setLocationType('');
        setDateFilter('all');
        setCustomDateRange({ start: '', end: '' });
        setPage(1);
    };

    const applyCity = (e: React.FormEvent) => {
        e.preventDefault();
        setCity(cityDraft.trim());
        setPage(1);
    };

    // Trending and recommendations show while browsing, not while searching or filtering
    const browsing = page === 1 && !search && !category && !locationType && priceFilter === 'all' && dateFilter === 'all';

    const resultLabel = `${pagination.total} ${pagination.total === 1 ? 'event' : 'events'}`;

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
                {/* Heading */}
                <div className="mb-7">
                    <h1 className="text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">
                        {city ? `Events in ${city}` : 'Upcoming events'}
                    </h1>
                    <form onSubmit={applyCity} className="mt-3 flex flex-wrap items-center gap-2 text-[17px] text-slate">
                        <label htmlFor="city" className="sr-only">City</label>
                        <input
                            id="city"
                            value={cityDraft}
                            onChange={(e) => setCityDraft(e.target.value)}
                            placeholder="Any city"
                            autoComplete="address-level2"
                            className="h-10 w-48 rounded-lg border border-line bg-white px-3 text-ink focus:outline-none focus:border-ink"
                        />
                        <Button type="submit" variant="outline" size="sm" className="h-10">Change city</Button>
                        {city && (
                            <button type="button" onClick={() => { setCity(''); setCityDraft(''); setPage(1); }} className="h-10 px-2 font-semibold text-ink hover:underline">
                                Show all cities
                            </button>
                        )}
                    </form>
                </div>

                {browsing && <DiscoverySections signedIn={Boolean(user)} city={city} />}
                {browsing && <h2 className="text-2xl font-bold mb-4">All events</h2>}

                {/* Filter bar */}
                <div role="search" className="flex flex-wrap gap-3 p-3 bg-white border border-line rounded-xl">
                    <label className="flex-[999_1_260px] flex items-center gap-2.5 bg-mist rounded-lg px-3.5 h-11">
                        <Search aria-hidden="true" className="w-[18px] h-[18px] text-slate shrink-0" />
                        <span className="sr-only">Search events</span>
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search events, venues or hosts"
                            className="w-full bg-transparent border-0 outline-none text-ink placeholder:text-text-muted"
                        />
                    </label>
                    <label className="flex-[1_1_160px]">
                        <span className="sr-only">Category</span>
                        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className={selectClass}>
                            <option value="">All categories</option>
                            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                    </label>
                    <label className="flex-[1_1_150px]">
                        <span className="sr-only">Date</span>
                        <select
                            value={dateFilter}
                            onChange={(e) => { setDateFilter(e.target.value as typeof dateFilter); setCustomDateRange({ start: '', end: '' }); setPage(1); }}
                            className={selectClass}
                        >
                            <option value="all">Any date</option>
                            <option value="today">Today</option>
                            <option value="week">This week</option>
                            <option value="month">This month</option>
                            <option value="custom">Choose dates…</option>
                        </select>
                    </label>
                    <label className="flex-[1_1_130px]">
                        <span className="sr-only">Price</span>
                        <select value={priceFilter} onChange={(e) => { setPriceFilter(e.target.value as typeof priceFilter); setPage(1); }} className={selectClass}>
                            <option value="all">Any price</option>
                            <option value="free">Free</option>
                            <option value="paid">Paid</option>
                        </select>
                    </label>
                    <label className="flex-[1_1_160px]">
                        <span className="sr-only">Format</span>
                        <select value={locationType} onChange={(e) => { setLocationType(e.target.value as typeof locationType); setPage(1); }} className={selectClass}>
                            <option value="">Any format</option>
                            <option value="physical">In person</option>
                            <option value="virtual">Online</option>
                            <option value="hybrid">Hybrid</option>
                        </select>
                    </label>

                    {dateFilter === 'custom' && (
                        <div className="basis-full flex flex-wrap items-center gap-3 pt-1">
                            <label className="flex items-center gap-2 text-sm text-slate">
                                From
                                <input type="date" value={customDateRange.start} onChange={(e) => { setCustomDateRange((r) => ({ ...r, start: e.target.value })); setPage(1); }} className="h-10 rounded-lg border border-line px-3 text-ink" />
                            </label>
                            <label className="flex items-center gap-2 text-sm text-slate">
                                To
                                <input type="date" value={customDateRange.end} onChange={(e) => { setCustomDateRange((r) => ({ ...r, end: e.target.value })); setPage(1); }} className="h-10 rounded-lg border border-line px-3 text-ink" />
                            </label>
                        </div>
                    )}
                </div>

                {/* Results header */}
                <div className="flex flex-wrap items-center justify-between gap-3 mt-6 mb-5">
                    <p className="text-slate" aria-live="polite">
                        {loading ? 'Loading events…' : resultLabel}
                        {hasActiveFilters && !loading && (
                            <button type="button" onClick={clearFilters} className="ml-3 font-semibold text-ink hover:underline">
                                Clear filters
                            </button>
                        )}
                    </p>
                    <label className="flex items-center gap-2 text-sm text-slate">
                        Sort by
                        <select value={sortBy} onChange={(e) => { setSortBy(e.target.value as SortOption); setPage(1); }} className="h-10 rounded-lg border border-line bg-white px-3 text-ink">
                            <option value="date_asc">Date, soonest first</option>
                            <option value="date_desc">Date, latest first</option>
                            <option value="popular">Most popular</option>
                            <option value="newest">Recently added</option>
                            <option value="price_asc">Price, low to high</option>
                            <option value="price_desc">Price, high to low</option>
                        </select>
                    </label>
                </div>

                {/* Loading */}
                {loading && (
                    <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr))]">
                        {[...Array(4)].map((_, i) => (
                            <div key={i} className="h-[150px] rounded-xl border border-line bg-white animate-pulse" />
                        ))}
                    </div>
                )}

                {/* Error */}
                {error && !loading && (
                    <div className="rounded-xl border border-line bg-white p-10 text-center">
                        <p className="text-danger mb-4">{error}</p>
                        <Button variant="outline" onClick={fetchEvents}>Try again</Button>
                    </div>
                )}

                {/* Empty */}
                {!loading && !error && events.length === 0 && (
                    <div className="rounded-xl border border-line bg-white p-12 text-center">
                        <h2 className="text-2xl font-bold mb-2">No events match these filters</h2>
                        <p className="text-slate mb-6">
                            {hasActiveFilters ? 'Try a different date or category, or clear the filters.' : 'Be the first to create one.'}
                        </p>
                        {hasActiveFilters
                            ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button>
                            : <Button variant="accent" onClick={() => (window.location.href = '/events/create')}>Create event</Button>}
                    </div>
                )}

                {/* Tickets */}
                {!loading && !error && events.length > 0 && (
                    <>
                        <h2 className="sr-only">Events</h2>
                        <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,500px),1fr))]">
                            {events.map((event) => <EventCard key={event.id} event={event} />)}
                        </div>

                        {pagination.totalPages > 1 && (
                            <nav aria-label="Pages" className="flex items-center justify-center gap-2 mt-10">
                                <Button variant="outline" size="icon" aria-label="Previous page" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                                    <ChevronLeft className="w-5 h-5" />
                                </Button>
                                <span className="px-3 text-slate tabular">Page {page} of {pagination.totalPages}</span>
                                <Button variant="outline" size="icon" aria-label="Next page" onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} disabled={!pagination.hasMore}>
                                    <ChevronRight className="w-5 h-5" />
                                </Button>
                            </nav>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
