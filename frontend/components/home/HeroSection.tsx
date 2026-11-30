import Link from 'next/link';
import { Clock, MapPin } from 'lucide-react';

const FIELDS = [
    { label: 'Title', value: 'Hyderabad AI Agents Hackathon' },
    { label: 'Categories', value: 'Technology, Education' },
    { label: 'When', value: 'Sat 20 Dec, 10:00 AM to Sun 21 Dec, 6:00 PM' },
    { label: 'Where', value: 'Madhapur, Hyderabad' },
    { label: 'Capacity', value: '200 people' },
];

/** Home hero: the product doing its job, one sentence becoming an event. */
export default function HeroSection() {
    return (
        <section className="bg-white border-b border-line">
            <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-24 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] items-center">
                <div>
                    <h1 className="text-[44px] sm:text-[56px] leading-[1.05] font-bold tracking-[-0.035em] max-w-[14ch]">
                        Plan an event from one sentence.
                    </h1>
                    <p className="mt-5 text-lg text-slate max-w-[46ch]">
                        Describe your event and Eventora drafts the title, description, categories and timing. Publish it,
                        and people nearby can find it and register.
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                        <Link href="/events/create" className="inline-flex items-center h-12 px-6 rounded-lg bg-marigold text-ink font-semibold hover:bg-[#E3952A]">
                            Create an event
                        </Link>
                        <Link href="/events/discover" className="inline-flex items-center h-12 px-6 rounded-lg border border-line bg-white text-ink font-semibold hover:bg-mist">
                            Browse events
                        </Link>
                    </div>
                </div>

                {/* Demo: prompt -> drafted event */}
                <div className="rounded-2xl border border-line bg-page p-5 sm:p-6" aria-label="Example of an event drafted from a prompt" role="img">
                    <div className="rounded-xl border border-line bg-white px-4 py-3.5 text-ink">
                        Weekend AI hackathon in Hyderabad for college students
                    </div>
                    <dl className="mt-4 rounded-xl border border-line bg-white divide-y divide-line">
                        {FIELDS.map((field, i) => (
                            <div
                                key={field.label}
                                className="hero-field grid grid-cols-[96px_minmax(0,1fr)] gap-3 px-4 py-3 text-[15px]"
                                style={{ animationDelay: `${300 + i * 180}ms` }}
                            >
                                <dt className="text-slate">{field.label}</dt>
                                <dd className="font-medium">{field.value}</dd>
                            </div>
                        ))}
                    </dl>

                    {/* The resulting ticket */}
                    <div className="ticket mt-4 hero-field" style={{ animationDelay: '1300ms' }}>
                        <div className="ticket-stub">
                            <span className="text-sm font-semibold">Dec</span>
                            <span className="text-[34px] font-bold leading-none tabular">20</span>
                            <span className="text-sm mt-1">Sat</span>
                        </div>
                        <span aria-hidden="true" className="ticket-notch left-[82px] -top-[11px]" style={{ background: 'var(--page)' }} />
                        <span aria-hidden="true" className="ticket-notch left-[82px] -bottom-[11px]" style={{ background: 'var(--page)' }} />
                        <div className="ticket-body flex flex-col gap-1">
                            <p className="text-[17px] font-bold">Hyderabad AI Agents Hackathon</p>
                            <p className="flex items-center gap-2 text-sm text-slate"><Clock aria-hidden="true" className="w-4 h-4" />10:00 AM to Sun, 6:00 PM</p>
                            <p className="flex items-center justify-between gap-2 text-sm text-slate">
                                <span className="flex items-center gap-2"><MapPin aria-hidden="true" className="w-4 h-4" />Madhapur, Hyderabad</span>
                                <span className="text-[15px] font-bold text-leaf">Free</span>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
