'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
    { href: '/dashboard', label: 'Events' },
    { href: '/dashboard/analytics', label: 'Analytics' },
];

/** Switches between the organizer's event list and analytics. */
export default function DashboardTabs() {
    const pathname = usePathname();
    return (
        <nav aria-label="Dashboard" className="mt-6 flex gap-1 border-b border-line">
            {TABS.map((tab) => {
                const active = pathname === tab.href;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        aria-current={active ? 'page' : undefined}
                        className={`px-4 h-11 inline-flex items-center -mb-px border-b-[3px] ${active ? 'border-marigold font-semibold text-ink' : 'border-transparent text-slate hover:text-ink'}`}
                    >
                        {tab.label}
                    </Link>
                );
            })}
        </nav>
    );
}
