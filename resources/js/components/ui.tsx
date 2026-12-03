import { Link } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';

import { useLocale } from '@/lib/i18n';

const control =
    'block min-h-11 w-full rounded-lg border border-line bg-white px-3 text-base text-ink placeholder:text-muted focus:border-brand focus:outline-none disabled:bg-surface disabled:text-muted';

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
    const { tMessage } = useLocale();

    return (
        <label className="grid gap-1.5">
            <span className="text-sm font-medium">{label}</span>
            {children}
            {error && <span className="text-sm text-danger">{tMessage(error)}</span>}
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
    primary: 'bg-brand text-brand-ink hover:bg-brand/90',
    secondary: 'border border-line bg-white text-ink hover:bg-surface',
    danger: 'border border-danger/30 bg-white text-danger hover:bg-danger/5',
};

const button =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium disabled:opacity-50';

export function Button({
    variant = 'primary',
    className = '',
    ...props
}: ComponentProps<'button'> & { variant?: keyof typeof buttons }) {
    return <button type="submit" {...props} className={`${button} ${buttons[variant]} ${className}`} />;
}

export function LinkButton({
    variant = 'primary',
    className = '',
    ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttons }) {
    return <Link {...props} className={`${button} ${buttons[variant]} ${className}`} />;
}

export function Card({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-white">
            {(title || actions) && (
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                    {title && <h2 className="font-semibold">{title}</h2>}
                    {actions}
                </header>
            )}
            <div className="p-4">{children}</div>
        </section>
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
