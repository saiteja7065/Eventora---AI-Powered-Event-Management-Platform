import Link from 'next/link';

const STEPS = [
    { title: 'Describe your event', body: 'Type a sentence like “Sunday yoga by the lake in Hyderabad for beginners”.' },
    { title: 'Review and publish', body: 'Adjust the drafted details, choose a cover photo and set the date, capacity and price.' },
    { title: 'Share and track', body: 'Share the event link and watch registrations come in from your dashboard.' },
];

export default function HowItWorksSection() {
    return (
        <section className="bg-white border-y border-line">
            <div className="max-w-[1200px] mx-auto px-6 py-20">
                <h2 className="text-[36px] font-bold tracking-[-0.025em]">How it works</h2>
                <ol className="mt-10 grid gap-8 md:grid-cols-3">
                    {STEPS.map((step, i) => (
                        <li key={step.title} className="border-t-2 border-ink pt-5">
                            <span className="text-sm font-semibold text-slate tabular">Step {i + 1}</span>
                            <h3 className="text-xl font-bold mt-1">{step.title}</h3>
                            <p className="text-slate mt-2">{step.body}</p>
                        </li>
                    ))}
                </ol>
                <Link href="/events/create" className="mt-12 inline-flex items-center h-12 px-6 rounded-lg bg-ink text-white font-semibold hover:bg-[#2B3149]">
                    Create your first event
                </Link>
            </div>
        </section>
    );
}
