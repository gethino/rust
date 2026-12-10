/** Amounts are whole dirhams (1.000 LYD = 1000); integer math keeps them exact. */
function split(dirhams: number | bigint): [sign: string, dinars: bigint, rest: string] {
    const value = BigInt(dirhams);
    const abs = value < 0n ? -value : value;

    return [value < 0n ? '-' : '', abs / 1000n, String(abs % 1000n).padStart(3, '0')];
}

/** `1234500` → `1,234.500`; with `compact`, whole dinars drop the zeros (`51000` → `51`) and fractions keep all three digits. */
export function formatMoney(dirhams: number | bigint, compact = false): string {
    const [sign, dinars, rest] = split(dirhams);
    const whole = `${sign}${dinars.toLocaleString('en-US')}`;

    return compact && rest === '000' ? whole : `${whole}.${rest}`;
}

/** `1234500` → `1234.500`, the value a price input starts with and the form sends; `compact` drops `.000`. */
export function moneyInput(dirhams: number, compact = false): string {
    const [sign, dinars, rest] = split(dirhams);

    return compact && rest === '000' ? `${sign}${dinars}` : `${sign}${dinars}.${rest}`;
}

const localDigits = /[٠-٩۰-۹]/g;

/**
 * Parse a typed decimal into thousandths without floats: `"1.5"` → `1500`, `"٢٫٥"` → `2500`.
 * The decimal point is `.` or the Arabic `٫`; a `,` is ambiguous (thousands or decimals), so it's rejected.
 * Returns null for anything that isn't a non-negative number with at most 3 decimals.
 */
export function parseMilli(input: string): number | null {
    const text = input
        .trim()
        .replace(localDigits, (digit) => String(digit.charCodeAt(0) & 0xf))
        .replace('٫', '.');
    const match = /^(\d*)(?:\.(\d{0,3}))?$/.exec(text);
    if (!match || (match[1] === '' && !match[2])) {
        return null;
    }

    const value = Number(match[1] || '0') * 1000 + Number((match[2] ?? '').padEnd(3, '0'));

    return Number.isSafeInteger(value) ? value : null;
}

/**
 * The text to send for a typed amount: ASCII `1.500` for anything parseMilli reads, so the server gets exactly
 * what the form added up, and the raw text otherwise, so the server reports the field.
 */
export function decimalInput(input: string): string {
    const milli = parseMilli(input);

    return milli === null ? input.trim() : moneyInput(milli);
}

/** `quantity × unit price`, rounded half-up to whole dirhams — the same math as the server. */
export function lineTotal(quantity: number, unitPrice: number): bigint {
    return (BigInt(quantity) * BigInt(unitPrice) + 500n) / 1000n;
}

/** `1500` thousandths → `1.5`, `2000` → `2`. */
export function formatQuantity(thousandths: number): string {
    const [sign, whole, rest] = split(thousandths);
    const fraction = rest.replace(/0+$/, '');

    return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}
