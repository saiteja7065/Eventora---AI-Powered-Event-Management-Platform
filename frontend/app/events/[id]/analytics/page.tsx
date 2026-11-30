'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import {
    ChartCard, ColumnChart, LineChart, Meter, StatTile, dayLabel, formatCount, type Datum,
} from '@/components/analytics/charts';
import { getEventAnalytics, type EventAnalytics } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–');

function when(value: string) {
    return new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

function timeLabel(iso: string) {
    return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export default function EventAnalyticsPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const [data, setData] = useState<EventAnalytics | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user || !id) return;
        let cancelled = false;
        getEventAnalytics(id).then((result) => {
            if (cancelled) return;
            if (result.success && result.data) setData(result.data);
            else setError(result.status === 403 ? 'Only the organizer can see this event’s analytics.' : result.error || 'Couldn’t load analytics.');
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, [user?.id, id]); // eslint-disable-line react-hooks/exhaustive-deps

    const e = data?.event;
    const t = data?.totals;

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1200px] mx-auto px-6 pt-10 pb-20">
                <Link href="/dashboard/analytics" className="inline-flex items-center gap-2 text-slate hover:text-ink">
                    <ArrowLeft className="w-4 h-4" /> All analytics
                </Link>

                {loading ? (
                    <div className="flex items-center gap-3 py-16 text-slate">
                        <Loader2 className="w-5 h-5 animate-spin" /> Loading analytics…
                    </div>
                ) : error || !data || !e || !t ? (
                    <p role="alert" className="mt-6 rounded-lg bg-red-50 text-danger px-4 py-3">{error || 'Couldn’t load analytics.'}</p>
                ) : (
                    <>
                        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <h1 className="text-[30px] sm:text-[40px] leading-[1.1] font-bold tracking-[-0.025em]">{e.title}</h1>
                                <p className="mt-2 text-slate">
                                    {when(e.startTime)} · {e.city}, {e.country}
                                    {e.status !== 'PUBLISHED' && <span className="ml-2 inline-block text-sm rounded-full px-2.5 py-0.5 border border-line bg-mist">{e.status === 'DRAFT' ? 'Draft' : e.status.toLowerCase()}</span>}
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <Link href={`/events/${e.id}`} className="inline-flex items-center h-10 px-4 rounded-lg border border-line bg-white font-semibold hover:bg-mist">View page</Link>
                                <Link href={`/events/${e.id}/check-in`} className="inline-flex items-center h-10 px-4 rounded-lg bg-ink text-white font-semibold hover:bg-ink-soft">Check in</Link>
                            </div>
                        </div>

                        <dl className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <StatTile label="Page views" value={formatCount(t.views)} note="your own visits aren’t counted" />
                            <StatTile
                                label="Registered"
                                value={formatCount(t.registered)}
                                note={e.capacity ? `of ${formatCount(e.capacity)} seats (${percent(t.registered, e.capacity)} full)` : 'no seat limit'}
                            />
                            <StatTile
                                label={e.hasStarted ? 'Checked in' : 'Cancellations'}
                                value={formatCount(e.hasStarted ? t.checkedIn : t.cancelled)}
                                note={e.hasStarted
                                    ? `${percent(t.checkedIn, t.registered)} of registered people turned up`
                                    : 'registrations later cancelled'}
                            />
                            {e.ticketPrice > 0 ? (
                                <StatTile label="Ticket value" value={rupees(t.ticketValue)} note={`valid tickets at ${rupees(e.ticketPrice)} each`} />
                            ) : (
                                <StatTile label="Views that registered" value={percent(t.registered + t.cancelled, t.views)} note={t.views > 0 ? 'registrations ÷ page views' : 'Needs page views first'} />
                            )}
                        </dl>

                        {e.capacity ? (
                            <div className="mt-4 rounded-xl border border-line bg-white px-5 py-4">
                                <div className="flex justify-between text-sm mb-2">
                                    <span className="font-semibold">Seats taken</span>
                                    <span className="tabular">{formatCount(t.registered)} of {formatCount(e.capacity)}{t.registered >= e.capacity ? ' · Full' : ''}</span>
                                </div>
                                <Meter value={t.registered} max={e.capacity} label={`${t.registered} of ${e.capacity} seats taken`} />
                            </div>
                        ) : null}

                        <ChartCard
                            className="mt-6"
                            title="Registered over time"
                            subtitle="Confirmed registrations at the end of each day, after cancellations"
                            table={{
                                columns: ['Date', 'Registered', 'New', 'Cancelled', 'Page views'],
                                rows: data.daily.map((d) => [dayLabel(d.date, 'full'), d.total, d.registrations, d.cancellations, d.views]),
                            }}
                        >
                            <LineChart
                                data={data.daily.map<Datum>((d) => ({
                                    key: d.date,
                                    label: dayLabel(d.date),
                                    fullLabel: dayLabel(d.date, 'full'),
                                    value: d.total,
                                    details: [
                                        ['new that day', formatCount(d.registrations)],
                                        ...(d.cancellations ? [['cancelled', formatCount(d.cancellations)] as [string, string]] : []),
                                    ],
                                }))}
                                valueLabel="registered"
                                reference={e.capacity ? { value: e.capacity, label: `Capacity ${formatCount(e.capacity)}` } : undefined}
                                ariaLabel={`Registered over time: ${t.registered} now${e.capacity ? ` of ${e.capacity} seats` : ''}. Use the table view for each day.`}
                            />
                        </ChartCard>

                        <div className="mt-6 grid gap-6 lg:grid-cols-2">
                            <ChartCard
                                title="Page views per day"
                                table={{ columns: ['Date', 'Views'], rows: data.daily.map((d) => [dayLabel(d.date, 'full'), d.views]) }}
                            >
                                <ColumnChart
                                    data={data.daily.map<Datum>((d) => ({ key: d.date, label: dayLabel(d.date), fullLabel: dayLabel(d.date, 'full'), value: d.views }))}
                                    valueLabel="views"
                                    ariaLabel={`Page views per day, ${t.views} in total. Use the table view for each day.`}
                                />
                            </ChartCard>

                            <ChartCard
                                title="Arrivals at the door"
                                subtitle={data.arrivals.length ? `Check-ins every ${data.bucketMinutes === 60 ? 'hour' : `${data.bucketMinutes} minutes`}` : undefined}
                                table={data.arrivals.length ? {
                                    columns: ['Time', 'Checked in'],
                                    rows: data.arrivals.map((a) => [timeLabel(a.at), a.count]),
                                } : undefined}
                            >
                                {data.arrivals.length === 0 ? (
                                    <p className="text-slate">
                                        Arrival times show here once you start checking people in.{' '}
                                        <Link href={`/events/${e.id}/check-in`} className="font-semibold text-ink underline">Open the scanner</Link>
                                    </p>
                                ) : (
                                    <ColumnChart
                                        data={data.arrivals.map<Datum>((a) => ({ key: a.at, label: timeLabel(a.at), fullLabel: `From ${timeLabel(a.at)}`, value: a.count }))}
                                        valueLabel="checked in"
                                        ariaLabel={`Arrivals: ${t.checkedIn} check-ins. Use the table view for each time slot.`}
                                    />
                                )}
                            </ChartCard>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
