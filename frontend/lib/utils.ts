import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

/** Format a date for <input type="datetime-local"> in the user's local timezone. */
export function toLocalInputValue(value: string | Date): string {
    const date = new Date(value)
    if (isNaN(date.getTime())) return ''
    const offsetMs = date.getTimezoneOffset() * 60 * 1000
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

function sameDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/**
 * Human-readable time range. Same-day events show "10:00 AM - 2:00 PM";
 * multi-day events include the end date: "10:00 AM - Dec 22, 10:00 AM".
 */
export function formatTimeRange(start: string | Date, end: string | Date): string {
    const s = new Date(start)
    const e = new Date(end)
    const time = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    if (sameDay(s, e)) return `${time(s)} - ${time(e)}`
    const endDate = e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    return `${time(s)} - ${endDate}, ${time(e)}`
}
