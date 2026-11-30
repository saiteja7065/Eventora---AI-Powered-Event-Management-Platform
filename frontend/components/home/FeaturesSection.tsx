const ORGANIZERS = [
    { title: 'Draft events with AI', body: 'Write one sentence; get a title, description, categories, date and capacity you can edit before publishing.' },
    { title: 'Cover photos', body: 'Pick a suggested photo or upload your own.' },
    { title: 'Know who’s coming', body: 'See registrations as they arrive, search the attendee list and export it as CSV.' },
    { title: 'Automatic emails', body: 'Attendees get a confirmation when they register; you get notified of each new registration.' },
];

const ATTENDEES = [
    { title: 'Events near you', body: 'Browse by city, date, category and price, or search by name, venue or host.' },
    { title: 'Register in one click', body: 'Free and paid events use the same simple flow, with live spots-left counts.' },
    { title: 'All your plans in one place', body: 'My tickets lists every event you’ve registered for, with dates and directions.' },
];

function FeatureList({ heading, items }: { heading: string; items: { title: string; body: string }[] }) {
    return (
        <div>
            <h3 className="text-[22px] font-bold mb-5">{heading}</h3>
            <ul className="border-t border-line">
                {items.map((item) => (
                    <li key={item.title} className="py-4 border-b border-line">
                        <p className="font-semibold">{item.title}</p>
                        <p className="text-slate mt-1">{item.body}</p>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function FeaturesSection() {
    return (
        <section className="max-w-[1200px] mx-auto px-6 py-20">
            <h2 className="text-[36px] font-bold tracking-[-0.025em] max-w-[22ch]">Everything an event needs, without the busywork</h2>
            <div className="mt-10 grid gap-12 md:grid-cols-2">
                <FeatureList heading="For organizers" items={ORGANIZERS} />
                <FeatureList heading="For attendees" items={ATTENDEES} />
            </div>
        </section>
    );
}
