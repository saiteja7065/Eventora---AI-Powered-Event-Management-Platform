import Link from 'next/link';
import { Clock, MapPin, Globe } from 'lucide-react';
import { getCategoryLabel } from '@/lib/categories';
import { formatTimeRange } from '@/lib/utils';

interface EventCardProps {
    event: {
        id: string;
        title: string;
        categories: string[];
        city: string;
        country: string;
        startTime: string | Date;
        endTime?: string | Date;
        ticketPrice: number;
        capacity?: number | null;
        locationType: string;
        registeredCount?: number;
    };
    /** A short line above the title, e.g. why it's recommended */
    note?: string;
}

/** Event shown as a ticket: date stub, perforation, details. */
export default function EventCard({ event, note }: EventCardProps) {
    const start = new Date(event.startTime);
    const month = start.toLocaleDateString('en-US', { month: 'short' });
    const day = start.getDate();
    const weekday = start.toLocaleDateString('en-US', { weekday: 'short' });
    const time = event.endTime
        ? formatTimeRange(event.startTime, event.endTime)
        : start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

    const isFree = event.ticketPrice === 0;
    const price = isFree ? 'Free' : `₹${event.ticketPrice.toLocaleString('en-IN')}`;

    const spotsLeft =
        event.capacity && event.registeredCount !== undefined
            ? Math.max(event.capacity - event.registeredCount, 0)
            : null;
    const fewLeft = spotsLeft !== null && event.capacity ? spotsLeft <= Math.max(5, event.capacity * 0.1) : false;

    const place =
        event.locationType === 'virtual'
            ? 'Online'
            : `${event.city}, ${event.country}${event.locationType === 'hybrid' ? ' and online' : ''}`;

    return (
        <Link href={`/events/${event.id}`} className="ticket text-ink">
            {/* Date stub */}
            <div className="ticket-stub">
                <span className="text-[15px] font-semibold">{month}</span>
                <span className="text-[38px] font-bold leading-none tabular tracking-tight">{day}</span>
                <span className="text-sm mt-1">{weekday}</span>
            </div>

            {/* Perforation notches */}
            <span aria-hidden="true" className="ticket-notch left-[82px] -top-[11px]" />
            <span aria-hidden="true" className="ticket-notch left-[82px] -bottom-[11px]" />

            {/* Details */}
            <div className="ticket-body flex flex-col gap-1.5">
                {note && <p className="text-[13px] font-semibold text-[#8A560A]">{note}</p>}
                <h3 className="text-[19px] font-bold leading-snug">{event.title}</h3>
                <p className="flex items-center gap-2 text-[15px] text-slate">
                    <Clock aria-hidden="true" className="w-4 h-4 shrink-0" />
                    <span>{time}</span>
                </p>
                <p className="flex items-center gap-2 text-[15px] text-slate">
                    {event.locationType === 'virtual'
                        ? <Globe aria-hidden="true" className="w-4 h-4 shrink-0" />
                        : <MapPin aria-hidden="true" className="w-4 h-4 shrink-0" />}
                    <span className="truncate">{place}</span>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2.5 mt-2">
                    <div className="flex flex-wrap gap-1.5">
                        {event.categories.slice(0, 2).map((category) => (
                            <span key={category} className="text-[13px] text-slate border border-line rounded-full px-2.5 py-0.5">
                                {getCategoryLabel(category)}
                            </span>
                        ))}
                    </div>
                    <div className="flex items-baseline gap-2.5">
                        {spotsLeft !== null && (
                            <span className={`text-sm ${fewLeft ? 'text-danger font-semibold' : 'text-slate'}`}>
                                {spotsLeft === 0 ? 'Full' : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}
                            </span>
                        )}
                        <span className={`text-[17px] font-bold ${isFree ? 'text-leaf' : 'text-ink'}`}>{price}</span>
                    </div>
                </div>
            </div>
        </Link>
    );
}
