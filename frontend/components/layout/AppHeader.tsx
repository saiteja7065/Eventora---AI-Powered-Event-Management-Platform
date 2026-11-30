'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const NAV_LINKS = [
    { href: '/events/discover', label: 'Discover' },
    { href: '/my-registrations', label: 'My tickets' },
    { href: '/dashboard', label: 'My events' },
];

function initials(nameOrEmail: string) {
    const parts = nameOrEmail.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U';
}

/** Top navigation shared by every page. */
export default function AppHeader() {
    const { user, loading, signOut } = useAuth();
    const pathname = usePathname();
    const router = useRouter();
    const [menuOpen, setMenuOpen] = useState(false);
    const [accountOpen, setAccountOpen] = useState(false);
    const accountRef = useRef<HTMLDivElement>(null);

    // Close the account menu on outside click
    useEffect(() => {
        if (!accountOpen) return;
        const onClick = (e: MouseEvent) => {
            if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
        };
        document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, [accountOpen]);

    const displayName: string = user?.user_metadata?.name || user?.email || '';
    const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

    const handleSignOut = async () => {
        setAccountOpen(false);
        await signOut();
        router.push('/');
    };

    return (
        <header className="bg-white border-b border-line">
            <nav aria-label="Main" className="max-w-[1200px] mx-auto px-6 min-h-[68px] flex items-center gap-8">
                <Link href={user ? '/events/discover' : '/'} className="text-[22px] font-bold tracking-tight text-ink">
                    Eventora
                </Link>

                {/* Desktop links */}
                <div className="hidden md:flex items-center gap-6 flex-1">
                    {NAV_LINKS.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            aria-current={isActive(link.href) ? 'page' : undefined}
                            className={`py-[22px] border-b-[3px] ${isActive(link.href)
                                ? 'border-marigold font-semibold text-ink'
                                : 'border-transparent text-slate hover:text-ink'
                                }`}
                        >
                            {link.label}
                        </Link>
                    ))}
                </div>

                <div className="ml-auto md:ml-0 flex items-center gap-3">
                    <Link
                        href="/events/create"
                        className="hidden sm:inline-flex items-center h-11 px-[18px] rounded-lg bg-marigold text-ink font-semibold hover:bg-[#E3952A]"
                    >
                        Create event
                    </Link>

                    {!loading && !user && (
                        <>
                            <Link href="/login" className="hidden sm:inline-flex items-center h-11 px-3 font-semibold text-ink hover:underline">
                                Sign in
                            </Link>
                            <Link href="/register" className="hidden sm:inline-flex items-center h-11 px-4 rounded-lg border border-line bg-white font-semibold text-ink hover:bg-mist">
                                Sign up
                            </Link>
                        </>
                    )}

                    {user && (
                        <div className="relative" ref={accountRef}>
                            <button
                                type="button"
                                onClick={() => setAccountOpen((o) => !o)}
                                aria-haspopup="menu"
                                aria-expanded={accountOpen}
                                aria-label="Account menu"
                                className="w-10 h-10 rounded-full bg-ink text-white text-sm font-semibold inline-flex items-center justify-center"
                            >
                                {initials(displayName)}
                            </button>
                            {accountOpen && (
                                <div role="menu" className="absolute right-0 mt-2 w-60 rounded-xl border border-line bg-white py-2 z-50">
                                    <div className="px-4 py-2 border-b border-line mb-1">
                                        <p className="font-semibold text-ink truncate">{user.user_metadata?.name || 'Your account'}</p>
                                        <p className="text-sm text-slate truncate">{user.email}</p>
                                    </div>
                                    <Link role="menuitem" href="/onboarding" onClick={() => setAccountOpen(false)} className="block px-4 py-2.5 text-ink hover:bg-mist">
                                        Interests and location
                                    </Link>
                                    <button role="menuitem" type="button" onClick={handleSignOut} className="w-full text-left px-4 py-2.5 text-ink hover:bg-mist">
                                        Sign out
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Mobile menu toggle */}
                    <button
                        type="button"
                        onClick={() => setMenuOpen((o) => !o)}
                        aria-expanded={menuOpen}
                        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                        className="md:hidden w-11 h-11 inline-flex items-center justify-center rounded-lg border border-line"
                    >
                        {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                    </button>
                </div>
            </nav>

            {/* Mobile menu */}
            {menuOpen && (
                <div className="md:hidden border-t border-line px-6 py-3 flex flex-col">
                    {NAV_LINKS.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            onClick={() => setMenuOpen(false)}
                            className={`py-3 ${isActive(link.href) ? 'font-semibold text-ink' : 'text-slate'}`}
                        >
                            {link.label}
                        </Link>
                    ))}
                    <Link href="/events/create" onClick={() => setMenuOpen(false)} className="mt-2 inline-flex justify-center items-center h-11 rounded-lg bg-marigold text-ink font-semibold">
                        Create event
                    </Link>
                    {!user && (
                        <div className="flex gap-3 mt-3">
                            <Link href="/login" className="flex-1 inline-flex justify-center items-center h-11 rounded-lg border border-line font-semibold">Sign in</Link>
                            <Link href="/register" className="flex-1 inline-flex justify-center items-center h-11 rounded-lg border border-line font-semibold">Sign up</Link>
                        </div>
                    )}
                </div>
            )}
        </header>
    );
}
