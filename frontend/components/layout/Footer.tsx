import Link from 'next/link';

export default function Footer() {
    return (
        <footer className="max-w-[1200px] mx-auto px-6 py-10 flex flex-wrap items-center justify-between gap-6 text-sm text-slate">
            <div>
                <p className="text-lg font-bold text-ink">Eventora</p>
                <p className="mt-1">Create and discover events.</p>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap gap-6">
                <Link href="/events/discover" className="hover:text-ink">Browse events</Link>
                <Link href="/events/create" className="hover:text-ink">Create an event</Link>
                <Link href="/login" className="hover:text-ink">Sign in</Link>
            </nav>
            <p className="basis-full">© {new Date().getFullYear()} Eventora</p>
        </footer>
    );
}
