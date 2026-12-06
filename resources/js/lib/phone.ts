/** Stored by the customer importer for customers who had no phone; never show it as a real number. */
export const PLACEHOLDER_PHONE = '+218000000000';

export function isPlaceholderPhone(phone: string | null | undefined): boolean {
    return phone === PLACEHOLDER_PHONE;
}

// Country calling codes the business is likely to meet; anything else is grouped by threes after a guessed code.
const countryCodes = new Set([
    '1',
    '7',
    '20',
    '30',
    '31',
    '33',
    '34',
    '39',
    '44',
    '49',
    '90',
    '212',
    '213',
    '216',
    '218',
    '249',
    '252',
    '253',
    '961',
    '962',
    '963',
    '964',
    '965',
    '966',
    '967',
    '968',
    '971',
    '972',
    '973',
    '974',
]);

const arabicDigits = /[٠-٩۰-۹]/g;

function asciiDigits(text: string): string {
    return text.replace(arabicDigits, (digit) => String(digit.charCodeAt(0) & 0xf));
}

function groups(digits: string, sizes: number[]): string {
    const parts: string[] = [];
    let rest = digits;

    for (const size of sizes) {
        if (rest.length === 0) break;
        parts.push(rest.slice(0, size));
        rest = rest.slice(size);
    }

    return [...parts, ...(rest ? [rest] : [])].join(' ');
}

/**
 * Group an international number for reading: `+218917141518` → `+218 91 714 1518`.
 * Works on partial input too, so it can format while typing. Local forms (`091…`) are grouped as typed.
 */
export function formatPhone(input: string): string {
    const text = asciiDigits(input).trim();
    const digits = text.replace(/\D/g, '');
    if (digits === '') return text.startsWith('+') ? '+' : '';
    if (!text.startsWith('+')) return groups(digits, [3, 3, 4]);

    const code = [3, 2, 1].map((length) => digits.slice(0, length)).find((candidate) => countryCodes.has(candidate));
    if (!code) return `+${groups(digits, [3, 3, 4])}`;

    const national = digits.slice(code.length);
    const sizes = code === '218' ? [2, 3, 4] : [3, 3, 4];

    return `+${code}${national ? ` ${groups(national, sizes)}` : ''}`;
}

/** Mirror of the server's `phone::normalize`: local Libyan forms get +218, `00` becomes `+`. */
export function normalizePhone(input: string): string {
    const text = asciiDigits(input).trim();
    const digits = text.replace(/\D/g, '');
    if (digits === '') return '';

    let international: string;
    if (text.startsWith('+')) {
        international = digits;
    } else if (digits.startsWith('00')) {
        international = digits.slice(2);
    } else if (digits.startsWith('0')) {
        international = `218${digits.slice(1)}`;
    } else if (/^9[1-5]\d{7}$/.test(digits)) {
        international = `218${digits}`;
    } else {
        international = digits;
    }

    return `+${international.startsWith('2180') ? `218${international.slice(4)}` : international}`;
}

/** A Google Maps link as pasted, or a search link for a copied address. */
export function mapUrl(location: string): string {
    const text = location.trim();

    return /^https?:\/\//i.test(text)
        ? text
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
}
