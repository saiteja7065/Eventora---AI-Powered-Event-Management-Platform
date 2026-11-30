'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import DashboardTabs from '@/components/analytics/DashboardTabs';
import {
    ChartCard, ColumnChart, Meter, RankedBars, StatTile, dayLabel, formatCount, type Datum,
} from '@/components/analytics/charts';
import { getOrganizerAnalytics, type OrganizerAnalytics } from '@/lib/api-client';
import { getCategoryLabel } from '@/lib/categories';
import { useAuth } from '@/lib/auth-context';

type Days = 7 | 30 | 90;
const PERIODS: { days: Days; label: string }[] = [
    { days: 7, label: 'Last 7 days' },
    { days: 30, label: 'Last 30 days' },
    { days: 90, label: 'Last 90 days' },
];

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–');

function eventDate(value: string) {
    return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AnalyticsPage() {
    const { user } = useAuth();
    const [days, setDays] = useState<Days>(30);
    const [data, setData] = useState<OrganizerAnalytics | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        getOrganizerAnalytics(days).then((result) => {
            if (cancelled) return;
            if (result.success && result.data) setData(result.data);
            else setError(result.error || 'Couldn’t load analytics.');
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, [user?.id, days]); // eslint-disable-line react-hooks/exhaustive-deps

    const choosePeriod = (next: Days) => {
        if (next === days) return;
        setLoading(true);
        setError('');
        setDays(next);
    };

    const periodName = `the previous ${days} days`;

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
                <h1 className="text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">Analytics</h1>
                <p className="mt-2 text-[17px] text-slate">How people find, register for and turn up to your events.</p>
                <DashboardTabs />

                {error && <p role="alert" className="mt-6 rounded-lg bg-red-50 text-danger px-4 py-3">{error}</p>}

                {!data && loading ? (
                    <div className="flex items-center gap-3 py-16 text-slate">
                        <Loader2 className="w-5 h-5 animate-spin" /> Loading analytics…
                    </div>
                ) : data && data.totals.events === 0 ? (
                    <div className="mt-8 rounded-xl border border-line bg-white p-12 text-center">
                        <h2 className="text-2xl font-bold mb-2">Nothing to measure yet</h2>
                        <p className="text-slate mb-6">Create and publish an event, and its views, registrations and check-ins show up here.</p>
                        <Link href="/events/create" className="inline-flex items-center h-11 px-5 rounded-lg bg-marigold text-ink font-semibold hover:bg-[#E3952A]">
                            Create event
                        </Link>
                    </div>
                ) : data ? (
                    <>
                        {/* All-time summary */}
                        <dl className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <StatTile
                                label="Registered"
                                value={formatCount(data.totals.registered)}
                                note={`across ${formatCount(data.totals.events)} event${data.totals.events === 1 ? '' : 's'}`}
                            />
                            <StatTile label="Upcoming events" value={formatCount(data.totals.upcoming)} note="published, not started yet" />
                            <StatTile
                                label="Show-up rate"
                                value={percent(data.totals.checkedIn, data.totals.pastRegistered)}
                                note={data.totals.pastRegistered > 0
                                    ? `${formatCount(data.totals.checkedIn)} of ${formatCount(data.totals.pastRegistered)} checked in at past events`
                                    : 'Shows once one of your events has ended'}
                            />
                            <StatTile label="Ticket value" value={rupees(data.totals.ticketValue)} note="valid paid tickets at list price" />
                        </dl>

                        <div className="mt-6 grid gap-6 lg:grid-cols-2">
                            <ChartCard
                                title="Upcoming events"
                                subtitle="Seats taken so far"
                                table={data.upcoming.length ? {
                                    columns: ['Event', 'Date', 'Registered', 'Capacity'],
                                    rows: data.upcoming.map((e) => [e.title, eventDate(e.startTime), e.registered, e.capacity ?? 'No limit']),
                                } : undefined}
                            >
                                {data.upcoming.length === 0 ? (
                                    <p className="text-slate">No upcoming published events.</p>
                                ) : (
                                    <ul className="space-y-4">
                                        {data.upcoming.map((e) => (
                                            <li key={e.id}>
                                                <div className="flex items-baseline justify-between gap-3">
                                                    <Link href={`/events/${e.id}/analytics`} className="font-semibold text-ink hover:underline truncate">{e.title}</Link>
                                                    <span className="text-sm tabular text-ink shrink-0">
                                                        {formatCount(e.registered)}
                                                        <span className="text-slate">{e.capacity ? ` of ${formatCount(e.capacity)}` : ' registered'}</span>
                                                    </span>
                                                </div>
                                                <p className="text-sm text-slate mb-1.5">
                                                    {eventDate(e.startTime)}
                                                    {e.capacity && e.registered >= e.capacity ? ' · Full' : ''}
                                                </p>
                                                {e.capacity ? <Meter value={e.registered} max={e.capacity} label={`${e.title}: ${e.registered} of ${e.capacity} seats taken`} /> : null}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </ChartCard>

                            <ChartCard title="Past events" subtitle="Who registered and who turned up">
                                {data.past.length === 0 ? (
                                    <p className="text-slate">Attendance shows here once one of your events has ended.</p>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm">
                                            <thead>
                                                <tr className="border-b border-line text-slate">
                                                    <th scope="col" className="font-medium py-2 pr-3">Event</th>
                                                    <th scope="col" className="font-medium py-2 px-3 text-right">Registered</th>
                                                    <th scope="col" className="font-medium py-2 px-3 text-right">Checked in</th>
                                                    <th scope="col" className="font-medium py-2 pl-3 text-right">Show-up</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {data.past.map((e) => (
                                                    <tr key={e.id} className="border-b border-line last:border-0">
                                                        <td className="py-2.5 pr-3">
                                                            <Link href={`/events/${e.id}/analytics`} className="font-semibold text-ink hover:underline">{e.title}</Link>
                                                            <p className="text-slate">{eventDate(e.startTime)}</p>
                                                        </td>
                                                        <td className="py-2.5 px-3 text-right tabular">{formatCount(e.registered)}</td>
                                                        <td className="py-2.5 px-3 text-right tabular">{formatCount(e.checkedIn)}</td>
                                                        <td className="py-2.5 pl-3 text-right tabular font-semibold">{percent(e.checkedIn, e.registered)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </ChartCard>
                        </div>

                        {/* Trends — everything below follows the period picker */}
                        <section aria-labelledby="trends" className="mt-12">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <h2 id="trends" className="text-2xl font-bold">Trends</h2>
                                <div role="radiogroup" aria-label="Period" className="inline-flex rounded-lg border border-line bg-white p-1">
                                    {PERIODS.map((p) => (
                                        <button
                                            key={p.days}
                                            type="button"
                                            role="radio"
                                            aria-checked={days === p.days}
                                            onClick={() => choosePeriod(p.days)}
                                            className={`h-9 px-3 rounded-md text-sm ${days === p.days ? 'bg-ink text-white font-semibold' : 'text-slate hover:text-ink'}`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <p className="mt-1 text-sm text-slate">
                                {dayLabel(data.period.from, 'full')} – {dayLabel(data.period.to, 'full')}
                                {loading && <span className="ml-2 inline-flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating…</span>}
                            </p>

                            <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
                                <dl className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    <StatTile
                                        label="New registrations"
                                        value={formatCount(data.current.registrations)}
                                        delta={{ current: data.current.registrations, previous: data.previous.registrations, upIsGood: true, period: periodName }}
                                    />
                                    <StatTile
                                        label="Cancellations"
                                        value={formatCount(data.current.cancellations)}
                                        delta={{ current: data.current.cancellations, previous: data.previous.cancellations, upIsGood: false, period: periodName }}
                                    />
                                    <StatTile
                                        label="Event page views"
                                        value={formatCount(data.current.views)}
                                        delta={{ current: data.current.views, previous: data.previous.views, upIsGood: true, period: periodName }}
                                    />
                                    <StatTile
                                        label="Views that registered"
                                        value={percent(data.current.registrations, data.current.views)}
                                        note={data.current.views > 0 ? 'new registrations ÷ page views' : 'Needs page views in this period'}
                                    />
                                </dl>

                                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                                    <ChartCard
                                        title="Registrations per day"
                                        subtitle="New registrations, including any later cancelled"
                                        table={{
                                            columns: ['Date', 'Registrations', 'Cancellations'],
                                            rows: data.daily.map((d) => [dayLabel(d.date, 'full'), d.registrations, d.cancellations]),
                                        }}
                                    >
                                        <ColumnChart
                                            data={data.daily.map<Datum>((d) => ({
                                                key: d.date,
                                                label: dayLabel(d.date),
                                                fullLabel: dayLabel(d.date, 'full'),
                                                value: d.registrations,
                                                details: d.cancellations ? [['cancelled', formatCount(d.cancellations)]] : undefined,
                                            }))}
                                            valueLabel="registrations"
                                            ariaLabel={`Registrations per day, ${data.current.registrations} in total. Use the table view for each day’s count.`}
                                        />
                                    </ChartCard>

                                    <ChartCard
                                        title="Event page views per day"
                                        subtitle="Visits to your event pages (your own visits aren’t counted)"
                                        table={{
                                            columns: ['Date', 'Views'],
                                            rows: data.daily.map((d) => [dayLabel(d.date, 'full'), d.views]),
                                        }}
                                    >
                                        <ColumnChart
                                            data={data.daily.map<Datum>((d) => ({
                                                key: d.date,
                                                label: dayLabel(d.date),
                                                fullLabel: dayLabel(d.date, 'full'),
                                                value: d.views,
                                            }))}
                                            valueLabel="views"
                                            ariaLabel={`Event page views per day, ${data.current.views} in total. Use the table view for each day’s count.`}
                                        />
                                    </ChartCard>
                                </div>

                                <ChartCard
                                    className="mt-6"
                                    title="Registrations by category"
                                    subtitle="Confirmed registrations made in this period. An event in two categories counts toward both."
                                >
                                    {data.categories.length === 0 ? (
                                        <p className="text-slate">No registrations in this period.</p>
                                    ) : (
                                        <RankedBars
                                            valueLabel="registrations"
                                            rows={data.categories.map((c) => ({ key: c.category, label: getCategoryLabel(c.category), value: c.registrations }))}
                                        />
                                    )}
                                </ChartCard>
                            </div>
                        </section>
                    </>
                ) : null}
            </main>
        </div>
    );
}
