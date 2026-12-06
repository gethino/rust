import { router } from '@inertiajs/react';
import { LayoutGrid, Rows3 } from 'lucide-react';
import { type MouseEvent, type ReactNode, useState } from 'react';

import { useLocale } from '@/lib/i18n';

export type ListLayout = 'table' | 'cards';

const storageKey = 'lists.layout';

/** The desktop list layout is a per-browser preference; phones always get cards. */
export function useListLayout() {
    const [layout, setLayout] = useState<ListLayout>(() => {
        try {
            return localStorage.getItem(storageKey) === 'cards' ? 'cards' : 'table';
        } catch {
            return 'table';
        }
    });

    const choose = (next: ListLayout) => {
        try {
            localStorage.setItem(storageKey, next);
        } catch {
            // Storage can be refused; the choice still applies to this page.
        }
        setLayout(next);
    };

    return [layout, choose] as const;
}

export function ListView({ layout, table, cards }: { layout: ListLayout; table: ReactNode; cards: ReactNode }) {
    if (layout === 'cards') {
        return <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">{cards}</div>;
    }

    return (
        <>
            <div className="hidden overflow-x-auto md:block">{table}</div>
            <div className="grid gap-3 p-4 md:hidden">{cards}</div>
        </>
    );
}

export function LayoutSwitch({ layout, onChange }: { layout: ListLayout; onChange: (layout: ListLayout) => void }) {
    const { t } = useLocale();
    const options = [
        { value: 'table', label: t('app.view_table'), icon: Rows3 },
        { value: 'cards', label: t('app.view_cards'), icon: LayoutGrid },
    ] as const;

    return (
        <div className="hidden rounded-[10px] border border-line bg-canvas p-0.5 md:flex dark:bg-white/5">
            {options.map(({ value, label, icon: Icon }) => (
                <button
                    key={value}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={layout === value}
                    onClick={() => onChange(value)}
                    className={`inline-flex size-10 items-center justify-center rounded-lg ${layout === value ? 'bg-surface text-brand-text shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                    <Icon aria-hidden className="size-[18px]" />
                </button>
            ))}
        </div>
    );
}

/** Table header and cell classes in the template's data-table style. */
export const th =
    'bg-canvas px-4 py-3 text-[11px] font-semibold tracking-wide whitespace-nowrap text-muted uppercase dark:bg-white/5';
export const td = 'border-t border-line px-4 py-3 align-middle';

const interactive = 'a, button, input, select, textarea, label, summary';

/**
 * Makes a whole table row or card open `href`. Real links, buttons and fields inside it keep their own clicks,
 * and the entry's own link stays for keyboards and for opening in a new tab.
 */
export function rowLink(href: string | null | undefined) {
    if (!href) {
        return { className: '' };
    }

    return {
        className: 'cursor-pointer',
        onClick: (event: MouseEvent) => {
            if ((event.target as HTMLElement).closest(interactive) || window.getSelection()?.toString()) {
                return;
            }
            if (event.metaKey || event.ctrlKey) {
                window.open(href, '_blank', 'noopener');
            } else {
                router.visit(href);
            }
        },
    };
}

/** A table row in the template's list style; with `href` the whole row is clickable. */
export function Row({ href, children }: { href?: string | null; children: ReactNode }) {
    const link = rowLink(href);

    return (
        <tr onClick={link.onClick} className={`hover:bg-canvas/60 dark:hover:bg-white/[0.03] ${link.className}`}>
            {children}
        </tr>
    );
}

/** A list entry on phones (and on desktop when cards are chosen); with `href` the whole card is clickable. */
export function ItemCard({ children, href }: { children: ReactNode; href?: string | null }) {
    const link = rowLink(href);

    return (
        <article
            onClick={link.onClick}
            className={`grid gap-3 rounded-xl border border-line p-4 ${href ? 'transition-shadow hover:shadow-md' : ''} ${link.className}`}
        >
            {children}
        </article>
    );
}

/** Labelled figures inside an ItemCard, two per row. */
export function ItemFigures({ items }: { items: [label: string, value: ReactNode][] }) {
    return (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            {items.map(([label, value], index) => (
                <div key={label} className={index % 2 === 1 ? 'text-end' : ''}>
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                </div>
            ))}
        </dl>
    );
}
