/** Amounts are whole dirhams (1.000 LYD = 1000); integer math keeps them exact. */
function split(dirhams: number): [sign: string, dinars: number, rest: string] {
    const abs = Math.abs(dirhams);

    return [dirhams < 0 ? '-' : '', Math.trunc(abs / 1000), String(abs % 1000).padStart(3, '0')];
}

/** `1234500` → `1,234.500` */
export function formatMoney(dirhams: number): string {
    const [sign, dinars, rest] = split(dirhams);

    return `${sign}${dinars.toLocaleString('en-US')}.${rest}`;
}

/** `1234500` → `1234.500`, the value a price input starts with. */
export function moneyInput(dirhams: number): string {
    const [sign, dinars, rest] = split(dirhams);

    return `${sign}${dinars}.${rest}`;
}

const localDigits = /[٠-٩۰-۹]/g;

/**
 * Parse a typed decimal into thousandths without floats: `"1.5"` → `1500`, `"٢٫٥"` → `2500`.
 * Returns null for anything that isn't a non-negative number with at most 3 decimals.
 */
export function parseMilli(input: string): number | null {
    const text = input
        .trim()
        .replace(localDigits, (digit) => String(digit.charCodeAt(0) & 0xf))
        .replace(/[٫,]/, '.');
    const match = /^(\d*)(?:\.(\d{0,3}))?$/.exec(text);
    if (!match || (match[1] === '' && !match[2])) {
        return null;
    }

    const value = Number(match[1] || '0') * 1000 + Number((match[2] ?? '').padEnd(3, '0'));

    return Number.isSafeInteger(value) ? value : null;
}

/** `quantity × unit price`, rounded half-up to whole dirhams — the same math as the server. */
export function lineTotal(quantity: number, unitPrice: number): number {
    return Number((BigInt(quantity) * BigInt(unitPrice) + 500n) / 1000n);
}

/** `1500` thousandths → `1.5`, `2000` → `2`. */
export function formatQuantity(thousandths: number): string {
    const [sign, whole, rest] = split(thousandths);
    const fraction = rest.replace(/0+$/, '');

    return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}
