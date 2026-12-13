/** Notes and coins the drawer holds, drawn as small SVGs so a cashier counts by sight. Values are in dirhams (1 LYD = 1000). */
const palette: Record<number, { fill: string; stroke: string }> = {
    50_000: { fill: '#ede9fe', stroke: '#7c3aed' },
    20_000: { fill: '#dcfce7', stroke: '#16a34a' },
    10_000: { fill: '#fef3c7', stroke: '#d97706' },
    5_000: { fill: '#dbeafe', stroke: '#2563eb' },
    1_000: { fill: '#fce7f3', stroke: '#db2777' },
    500: { fill: '#f1f5f9', stroke: '#64748b' },
    250: { fill: '#f5f5f4', stroke: '#78716c' },
};

function label(value: number) {
    const dinars = value / 1000;

    return Number.isInteger(dinars) ? String(dinars) : String(dinars).replace(/^0/, '');
}

export function Denomination({ value, className = 'h-9 w-16' }: { value: number; className?: string }) {
    const { fill, stroke } = palette[value] ?? palette[1_000];
    const text = label(value);

    if (value < 1000) {
        return (
            <svg viewBox="0 0 40 40" aria-hidden className={className} role="img">
                <circle cx="20" cy="20" r="18" fill={fill} stroke={stroke} strokeWidth="2" />
                <circle cx="20" cy="20" r="13.5" fill="none" stroke={stroke} strokeWidth="1" strokeDasharray="2 2" />
                <text
                    x="20"
                    y="24.5"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill={stroke}
                    fontFamily="inherit"
                >
                    {text}
                </text>
            </svg>
        );
    }

    return (
        <svg viewBox="0 0 64 36" aria-hidden className={className} role="img">
            <rect x="1" y="1" width="62" height="34" rx="4" fill={fill} stroke={stroke} strokeWidth="2" />
            <rect x="5" y="5" width="54" height="26" rx="2" fill="none" stroke={stroke} strokeWidth="0.75" />
            <circle cx="32" cy="18" r="9" fill="#ffffff" fillOpacity="0.7" stroke={stroke} strokeWidth="1" />
            <text x="32" y="22" textAnchor="middle" fontSize="11" fontWeight="700" fill={stroke} fontFamily="inherit">
                {text}
            </text>
            <circle cx="11" cy="10" r="2" fill={stroke} />
            <circle cx="53" cy="26" r="2" fill={stroke} />
            <path d="M8 26h10M46 10h10" stroke={stroke} strokeWidth="1" strokeLinecap="round" />
        </svg>
    );
}
