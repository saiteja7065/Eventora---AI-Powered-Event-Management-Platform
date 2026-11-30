/**
 * Date helpers for analytics. Days are calendar days in the organizer's time zone,
 * written as 'YYYY-MM-DD' keys so the backend and the charts agree on boundaries.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** True if the runtime (and therefore Postgres, which uses the same IANA names) knows this zone. */
export function isValidTimeZone(tz: unknown): tz is string {
    if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
    } catch {
        return false;
    }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** 'YYYY-MM-DD' for the calendar day this instant falls on in `tz`. */
export function localDayKey(date: Date, tz: string): string {
    let fmt = formatters.get(tz);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
        formatters.set(tz, fmt);
    }
    return fmt.format(date); // en-CA formats as YYYY-MM-DD
}

function keyToUtc(key: string): number {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
}

function utcToKey(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
}

/** Shift a day key by whole days (calendar arithmetic, unaffected by DST). */
export function addDays(key: string, days: number): string {
    return utcToKey(keyToUtc(key) + days * DAY_MS);
}

/** Every day key from `start` to `end`, inclusive. */
export function dayRange(start: string, end: string): string[] {
    const keys: string[] = [];
    for (let t = keyToUtc(start), last = keyToUtc(end); t <= last; t += DAY_MS) keys.push(utcToKey(t));
    return keys;
}

/** Number of days from `start` to `end` (end − start). */
export function daysBetween(start: string, end: string): number {
    return Math.round((keyToUtc(end) - keyToUtc(start)) / DAY_MS);
}
