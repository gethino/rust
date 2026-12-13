import type { Locale } from '@/types';

/** `2026-11` moved by `delta` months: `shiftMonth('2026-12', 1)` → `2027-01`. */
export function shiftMonth(month: string, delta: number): string {
    const [year, number] = month.split('-').map(Number);
    const index = year * 12 + number - 1 + delta;

    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** A `YYYY-MM` month's name, with Western digits like every other number in the app. */
export function formatMonth(month: string, locale: Locale, style: 'long' | 'short' | 'with-year' = 'long'): string {
    const [year, number] = month.split('-').map(Number);
    const options: Intl.DateTimeFormatOptions =
        style === 'with-year' ? { month: 'long', year: 'numeric' } : { month: style };

    return new Intl.DateTimeFormat(locale, { ...options, numberingSystem: 'latn', timeZone: 'UTC' }).format(
        new Date(Date.UTC(year, number - 1, 1)),
    );
}

/** The business runs on Libyan time, whatever the browser's clock says. */
const BUSINESS_ZONE = 'Africa/Tripoli';

/** `12 Dec 2026, 01:26` in Tripoli time. */
export function formatDateTime(value: string, locale: Locale): string {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LY' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        numberingSystem: 'latn',
        timeZone: BUSINESS_ZONE,
    }).format(new Date(value));
}

/** `01:26` in Tripoli time. */
export function formatTime(value: string, locale: Locale): string {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-LY' : 'en-GB', {
        timeStyle: 'short',
        numberingSystem: 'latn',
        timeZone: BUSINESS_ZONE,
    }).format(new Date(value));
}
