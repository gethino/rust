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
