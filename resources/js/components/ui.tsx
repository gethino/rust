import { Link } from '@inertiajs/react';
import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import { DateInput } from '@/components/DateInput';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { formatPhone, isPlaceholderPhone, normalizePhone } from '@/lib/phone';

const control =
    'block min-h-11 w-full rounded-[10px] border border-line bg-surface px-3.5 text-base text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/5';

export function Field({
    label,
    error,
    tour,
    children,
}: {
    label: string;
    error?: string;
    /** Marks the field for a guided tour. */
    tour?: string;
    children: ReactNode;
}) {
    const { tMessage } = useLocale();

    return (
        <label data-tour={tour} className="grid gap-1.5">
            <span className="text-[13px] font-medium">{label}</span>
            {children}
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
        </label>
    );
}

/** Left-to-right content (emails, codes, dates) still sits on the right edge of an Arabic page. */
export function Input(props: ComponentProps<'input'>) {
    const { dir, t } = useLocale();
    if (props.type === 'date') return <DateInput {...props} />;

    const [revealed, setRevealed] = useState(false);
    const align = props.dir === 'ltr' && dir === 'rtl' ? 'text-right' : '';
    const input = (
        <input
            {...props}
            type={props.type === 'password' && revealed ? 'text' : props.type}
            className={`${control} ${align} ${props.type === 'password' ? 'pe-11' : ''} ${props.className ?? ''}`}
        />
    );

    if (props.type !== 'password') return input;

    const Icon = revealed ? EyeOff : Eye;

    return (
        <div className="relative">
            {input}
            <button
                type="button"
                aria-label={revealed ? t('app.password_hide') : t('app.password_show')}
                onClick={() => setRevealed(!revealed)}
                className="absolute inset-y-0 end-0 grid w-11 place-items-center text-muted hover:text-ink"
            >
                <Icon aria-hidden className="size-4" />
            </button>
        </div>
    );
}

const latin = /[A-Za-z]/;

/**
 * English names read in Sentence Case: each word starts with a capital. Text typed all in capitals or all in
 * lowercase is fully normalized (`ahmed ALI` stays mixed, `AHMED ALI` becomes `Ahmed Ali`); mixed text such as
 * `AMLY School` keeps its capitals and only gets lowercase word starts raised. Arabic is left alone.
 */
export function nameCase(text: string): string {
    if (!latin.test(text)) return text;

    const letters = text.replace(/[^A-Za-z]/g, '');
    const uniform = letters === letters.toUpperCase() || letters === letters.toLowerCase();
    const base = uniform && letters.length > 1 ? text.toLowerCase() : text;

    return base.replace(
        /(^|[\s\-'’.(/])([a-z])/g,
        (_match, before: string, letter: string) => before + letter.toUpperCase(),
    );
}

/** A name field that shows English names in Sentence Case as they are typed. */
export function NameInput({ onChange, onBlur, defaultValue, ...props }: ComponentProps<'input'>) {
    const [value, setValue] = useState(nameCase(String(defaultValue ?? '')));

    return (
        <Input
            autoComplete="off"
            {...props}
            value={props.value === undefined ? value : nameCase(String(props.value))}
            onChange={(event) => {
                const cased = nameCase(event.target.value);
                const caret = event.target.selectionStart;
                if (cased !== event.target.value) {
                    event.target.value = cased;
                    event.target.setSelectionRange(caret, caret);
                }
                setValue(cased);
                onChange?.(event);
            }}
            onBlur={(event) => {
                setValue((current) => current.trim());
                onBlur?.(event);
            }}
        />
    );
}

/** Keep digits and one decimal point: Arabic digits and `٫` become ASCII, letters and commas are dropped. */
function numeric(text: string): string {
    const ascii = text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf)).replace('٫', '.');
    const [whole, ...rest] = ascii.replace(/[^\d.]/g, '').split('.');

    return rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 3)}`;
}

/** An amount or quantity: numbers only (up to three decimals), whether typed or pasted. */
export function MoneyInput({ onChange, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
    return (
        <Input
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            {...props}
            onChange={(event) => {
                const cleaned = numeric(event.target.value);
                if (cleaned !== event.target.value) {
                    event.target.value = cleaned;
                }
                onChange?.(event);
            }}
        />
    );
}

/** A phone number shown in groups while typing (`+218 91 714 1518`); local forms become international on blur. */
export function PhoneInput({ defaultValue, onChange, onBlur, ...props }: ComponentProps<'input'>) {
    const [value, setValue] = useState(formatPhone(String(defaultValue ?? '')));
    const input = useRef<HTMLInputElement>(null);
    const caret = useRef<number | null>(null);

    useLayoutEffect(() => {
        if (caret.current !== null && input.current && document.activeElement === input.current) {
            input.current.setSelectionRange(caret.current, caret.current);
        }
        caret.current = null;
    }, [value]);

    return (
        <Input
            dir="ltr"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            {...props}
            ref={input}
            value={value}
            onChange={(event) => {
                const raw = event.target.value;
                const digitsBeforeCaret = raw
                    .slice(0, event.target.selectionStart ?? raw.length)
                    .replace(/\D/g, '').length;
                const formatted = formatPhone(raw);

                let seen = 0;
                let position = 0;
                while (position < formatted.length && seen < digitsBeforeCaret) {
                    if (/\d/.test(formatted[position])) seen += 1;
                    position += 1;
                }
                caret.current = position;
                setValue(formatted);
                onChange?.(event);
            }}
            onBlur={(event) => {
                setValue(formatPhone(normalizePhone(value)));
                onBlur?.(event);
            }}
        />
    );
}

/** One of a few choices as buttons; submits like a radio group, so it works inside an Inertia `<Form>`. */
export function Segmented({
    name,
    options,
    defaultValue,
    value,
    onChange,
    label,
}: {
    name?: string;
    options: { value: string; label: ReactNode }[];
    defaultValue?: string;
    value?: string;
    onChange?: (value: string) => void;
    label: string;
}) {
    return (
        <div
            role="radiogroup"
            aria-label={label}
            className="grid auto-cols-fr grid-flow-col rounded-[10px] border border-line bg-canvas p-0.5 dark:bg-white/5"
        >
            {options.map((option) => (
                <label key={option.value} className="cursor-pointer">
                    <input
                        type="radio"
                        name={name}
                        value={option.value}
                        className="peer sr-only"
                        defaultChecked={value === undefined ? defaultValue === option.value : undefined}
                        checked={value === undefined ? undefined : value === option.value}
                        onChange={() => onChange?.(option.value)}
                    />
                    <span className="flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-muted transition-colors peer-checked:bg-surface peer-checked:text-brand-text peer-checked:shadow-sm peer-focus-visible:ring-3 peer-focus-visible:ring-brand/30 dark:peer-checked:bg-white/10">
                        {option.label}
                    </span>
                </label>
            ))}
        </div>
    );
}

export function Textarea(props: ComponentProps<'textarea'>) {
    // One line tall to start; `field-sizing` grows it as more is typed (browsers without it keep the one line and scroll).
    return (
        <textarea
            rows={1}
            {...props}
            className={`${control} field-sizing-content max-h-60 resize-none py-2.5 ${props.className ?? ''}`}
        />
    );
}

export { Select } from '@/components/Select';

const buttons = {
    primary: 'border-brand bg-brand text-white hover:bg-brand-strong',
    secondary: 'border-line bg-canvas text-ink hover:bg-line/60 dark:bg-white/[0.07]',
    danger: 'border-danger/30 bg-surface text-danger-text hover:bg-danger-soft',
    ghost: 'border-transparent text-muted hover:bg-canvas hover:text-ink',
};

const button =
    'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-4 text-sm font-semibold transition-colors disabled:opacity-50';

type Variant = keyof typeof buttons;

export function Button({
    variant = 'primary',
    icon: Icon,
    className = '',
    children,
    ...props
}: ComponentProps<'button'> & { variant?: Variant; icon?: LucideIcon }) {
    return (
        <button type="submit" {...props} className={`${button} ${buttons[variant]} ${className}`}>
            {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
            {children}
        </button>
    );
}

export function LinkButton({
    variant = 'primary',
    icon: Icon,
    className = '',
    children,
    ...props
}: ComponentProps<typeof Link> & { variant?: Variant; icon?: LucideIcon }) {
    return (
        <Link {...props} className={`${button} ${buttons[variant]} ${className}`}>
            {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
            {children}
        </Link>
    );
}

/** A button-styled plain link, for files and pages Inertia shouldn't visit (PDFs, downloads). */
export function AnchorButton({
    variant = 'primary',
    icon: Icon,
    className = '',
    children,
    ...props
}: ComponentProps<'a'> & { variant?: Variant; icon?: LucideIcon }) {
    return (
        <a {...props} className={`${button} ${buttons[variant]} ${className}`}>
            {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
            {children}
        </a>
    );
}

const iconButton =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-canvas hover:text-ink';

/** A square 44px button for a single icon; the label is for screen readers and the tooltip. */
export function IconButton({
    icon: Icon,
    label,
    className = '',
    ...props
}: ComponentProps<'button'> & { icon: LucideIcon; label: string }) {
    return (
        <button type="button" aria-label={label} title={label} {...props} className={`${iconButton} ${className}`}>
            <Icon aria-hidden className="size-5" />
        </button>
    );
}

export function IconLink({
    icon: Icon,
    label,
    ...props
}: ComponentProps<typeof Link> & { icon: LucideIcon; label: string }) {
    return (
        <Link aria-label={label} title={label} {...props} className={iconButton}>
            <Icon aria-hidden className="size-5" />
        </Link>
    );
}

/** A square 44px plain link for a single icon, for files Inertia shouldn't visit (receipts, PDFs). */
export function IconAnchor({ icon: Icon, label, ...props }: ComponentProps<'a'> & { icon: LucideIcon; label: string }) {
    return (
        <a aria-label={label} title={label} {...props} className={iconButton}>
            <Icon aria-hidden className="size-5" />
        </a>
    );
}

export function Card({
    title,
    icon: Icon,
    actions,
    flush = false,
    tour,
    children,
}: {
    title?: string;
    icon?: LucideIcon;
    actions?: ReactNode;
    /** Drop the body padding for edge-to-edge content such as tables. */
    flush?: boolean;
    /** Marks the card for a guided tour. */
    tour?: string;
    children: ReactNode;
}) {
    return (
        <section data-tour={tour} className="overflow-clip rounded-2xl border border-line bg-surface">
            {(title || actions) && (
                <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
                    {title && (
                        <h2 className="flex items-center gap-3 font-semibold">
                            {Icon && (
                                <span className="inline-flex size-9 items-center justify-center rounded-[10px] bg-brand-soft text-brand-text">
                                    <Icon aria-hidden className="size-[18px]" />
                                </span>
                            )}
                            {title}
                        </h2>
                    )}
                    {actions}
                </header>
            )}
            <div className={flush ? 'mt-4' : 'p-4 sm:p-5'}>{children}</div>
        </section>
    );
}

const badges = {
    success: 'bg-brand-soft text-brand-text',
    warning: 'bg-warning-soft text-warning-text',
    danger: 'bg-danger-soft text-danger-text',
    info: 'bg-info-soft text-info-text',
    gray: 'bg-canvas text-muted dark:bg-white/10',
};

export function Badge({
    tone = 'gray',
    icon: Icon,
    children,
}: {
    tone?: keyof typeof badges;
    icon?: LucideIcon;
    children: ReactNode;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${badges[tone]}`}
        >
            {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
            {children}
        </span>
    );
}

/** Nothing to show yet; `action` is the one obvious next step, such as a button that creates the first record. */
export function EmptyState({
    icon: Icon,
    children,
    action,
}: {
    icon: LucideIcon;
    children: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="grid justify-items-center gap-3 px-4 py-10 text-center text-muted">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-canvas dark:bg-white/5">
                <Icon aria-hidden className="size-6" />
            </span>
            <p>{children}</p>
            {action}
        </div>
    );
}

/** Keep phone numbers, emails and document codes left-to-right inside Arabic text. */
export function Ltr({ children }: { children: ReactNode }) {
    return (
        <bdi dir="ltr" className="tabular-nums">
            {children}
        </bdi>
    );
}

/** An amount in dirhams with its currency; `currencyClassName` sizes the currency in large figures. */
export function Money({
    value,
    compact = false,
    currencyClassName = '',
}: {
    value: number;
    /** Drops `.000` from whole dinars; for headline figures, not columns of amounts. */
    compact?: boolean;
    currencyClassName?: string;
}) {
    const { t } = useLocale();

    return (
        <>
            <Ltr>{formatMoney(value, compact)}</Ltr> <span className={currencyClassName}>{t('app.currency')}</span>
        </>
    );
}

const statTones = {
    brand: 'bg-brand-soft text-brand-text',
    info: 'bg-info-soft text-info-text',
    warning: 'bg-warning-soft text-warning-text',
    danger: 'bg-danger-soft text-danger-text',
};

/** A headline figure card, linking to its details when `href` is given. */
export function Stat({
    icon: Icon,
    tone,
    label,
    hint,
    href,
    className = '',
    children,
}: {
    icon: LucideIcon;
    tone: keyof typeof statTones;
    label: string;
    /** A one-line definition of the figure. */
    hint?: string;
    href?: string;
    className?: string;
    children: ReactNode;
}) {
    const body = (
        <div className="flex flex-col items-start gap-3 @sm:flex-row @sm:items-center @sm:gap-4">
            <span
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 ${statTones[tone]}`}
            >
                <Icon aria-hidden className="size-5 sm:size-6" />
            </span>
            <div className="min-w-0">
                <p className="text-xl font-bold sm:text-3xl">{children}</p>
                <p className="mt-1 text-sm text-muted">{label}</p>
                {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
            </div>
        </div>
    );
    // The icon sits beside the figure only when the card itself is wide enough for both.
    const card = '@container block rounded-2xl border border-line bg-surface p-4 sm:p-5';

    return href ? (
        <Link href={href} className={`${card} transition-shadow hover:shadow-md ${className}`}>
            {body}
        </Link>
    ) : (
        <div className={`${card} ${className}`}>{body}</div>
    );
}

/** A phone number in groups, left-to-right; the importer's placeholder number shows as a dash. */
export function Phone({ phone }: { phone: string }) {
    return isPlaceholderPhone(phone) ? <span className="text-muted">—</span> : <Ltr>{formatPhone(phone)}</Ltr>;
}

/** A phone number that opens a WhatsApp chat. */
/** `tight` drops the 44px touch height for use inside a block of text lines. */
export function WhatsApp({ phone, tight = false }: { phone: string; tight?: boolean }) {
    const { t } = useLocale();

    if (isPlaceholderPhone(phone)) {
        return <span className="inline-flex min-h-11 items-center text-muted">—</span>;
    }

    return (
        <a
            href={`https://wa.me/${phone.replace('+', '')}`}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center font-medium text-brand-text hover:underline ${tight ? '' : 'min-h-11'}`}
            aria-label={`${t('customers.whatsapp')} ${phone}`}
        >
            <Ltr>{formatPhone(phone)}</Ltr>
        </a>
    );
}
