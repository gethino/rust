import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';

const control =
    'block min-h-11 w-full rounded-[10px] border border-line bg-surface px-3.5 text-base text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/5';

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
    const { tMessage } = useLocale();

    return (
        <label className="grid gap-1.5">
            <span className="text-[13px] font-medium">{label}</span>
            {children}
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
        </label>
    );
}

export function Input(props: ComponentProps<'input'>) {
    return <input {...props} className={`${control} ${props.className ?? ''}`} />;
}

export function Textarea(props: ComponentProps<'textarea'>) {
    return <textarea rows={3} {...props} className={`${control} py-2.5 ${props.className ?? ''}`} />;
}

export function Select(props: ComponentProps<'select'>) {
    return <select {...props} className={`${control} ${props.className ?? ''}`} />;
}

const buttons = {
    primary: 'border-brand bg-brand text-white hover:bg-brand-strong',
    secondary: 'border-line bg-canvas text-ink hover:bg-line/60 dark:bg-white/[0.07]',
    danger: 'border-danger/30 bg-surface text-danger-text hover:bg-danger-soft',
    ghost: 'border-transparent text-muted hover:bg-canvas hover:text-ink',
};

const button =
    'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border px-4 text-sm font-medium transition-colors disabled:opacity-50';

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
    children,
}: {
    title?: string;
    icon?: LucideIcon;
    actions?: ReactNode;
    /** Drop the body padding for edge-to-edge content such as tables. */
    flush?: boolean;
    children: ReactNode;
}) {
    return (
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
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

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof badges; children: ReactNode }) {
    return (
        <span
            className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${badges[tone]}`}
        >
            {children}
        </span>
    );
}

export function EmptyState({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
    return (
        <div className="grid justify-items-center gap-3 px-4 py-10 text-center text-muted">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-canvas dark:bg-white/5">
                <Icon aria-hidden className="size-6" />
            </span>
            <p>{children}</p>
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
export function Money({ value, currencyClassName = '' }: { value: number; currencyClassName?: string }) {
    const { t } = useLocale();

    return (
        <>
            <Ltr>{formatMoney(value)}</Ltr> <span className={currencyClassName}>{t('app.currency')}</span>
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
    children,
}: {
    icon: LucideIcon;
    tone: keyof typeof statTones;
    label: string;
    /** A one-line definition of the figure. */
    hint?: string;
    href?: string;
    children: ReactNode;
}) {
    const body = (
        <>
            <span
                className={`inline-flex size-10 items-center justify-center rounded-xl sm:size-12 ${statTones[tone]}`}
            >
                <Icon aria-hidden className="size-5 sm:size-6" />
            </span>
            <p className="mt-3 text-xl font-bold sm:mt-4 sm:text-3xl">{children}</p>
            <p className="mt-1 text-sm text-muted">{label}</p>
            {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </>
    );
    const card = 'block rounded-2xl border border-line bg-surface p-4 sm:p-5';

    return href ? (
        <Link href={href} className={`${card} transition-shadow hover:shadow-md`}>
            {body}
        </Link>
    ) : (
        <div className={card}>{body}</div>
    );
}

/** A phone number that opens a WhatsApp chat. */
export function WhatsApp({ phone }: { phone: string }) {
    const { t } = useLocale();

    return (
        <a
            href={`https://wa.me/${phone.replace('+', '')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center font-medium text-brand-text hover:underline"
            aria-label={`${t('customers.whatsapp')} ${phone}`}
        >
            <Ltr>{phone}</Ltr>
        </a>
    );
}
