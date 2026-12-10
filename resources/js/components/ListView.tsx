import { router } from '@inertiajs/react';
import { ArrowDown, ArrowUp, ArrowUpDown, LayoutGrid, Rows3 } from 'lucide-react';
import { type CSSProperties, type MouseEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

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
        return <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">{cards}</div>;
    }

    return (
        <>
            {/* Clipping (not scrolling) from lg keeps the sticky headings working against the page. */}
            <div className="hidden overflow-x-auto md:block lg:overflow-x-clip">{table}</div>
            <div className="grid grid-cols-1 gap-3 p-4 md:hidden">{cards}</div>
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
/** Headings stick under the app header (h-16) while a long list scrolls. */
export const th =
    'z-10 bg-canvas px-4 py-3 lg:sticky lg:top-[calc(4rem+var(--banner-h,0px))] text-xs font-semibold whitespace-nowrap text-muted shadow-[0_1px_0_var(--color-line)] dark:bg-white/5';
export const td = 'border-t border-line px-4 py-3.5 align-middle';

export interface Order {
    sort: string;
    dir: 'asc' | 'desc';
}

/** Re-sorts the list server-side, keeping the search and filters and returning to page one. */
function sortBy(sort: string, dir: Order['dir']) {
    const query = new URLSearchParams(window.location.search);
    query.set('sort', sort);
    query.set('dir', dir);
    query.delete('page');
    router.get(`${window.location.pathname}?${query.toString()}`, {}, { preserveScroll: true });
}

/** A table heading that sorts the list by `field`: first click ascending, again to flip. */
export function SortTh({
    field,
    order,
    children,
    className = '',
}: {
    field: string;
    order: Order;
    children: ReactNode;
    className?: string;
}) {
    const active = order.sort === field;
    const Icon = !active ? ArrowUpDown : order.dir === 'asc' ? ArrowUp : ArrowDown;

    return (
        <th
            className={`${th} ${className}`}
            aria-sort={active ? (order.dir === 'asc' ? 'ascending' : 'descending') : undefined}
        >
            <button
                type="button"
                onClick={() => sortBy(field, active && order.dir === 'asc' ? 'desc' : 'asc')}
                className={`inline-flex items-center gap-1 font-semibold hover:text-ink ${active ? 'text-ink' : ''}`}
            >
                {children}
                <Icon aria-hidden className={`size-3.5 ${active ? '' : 'opacity-40'}`} />
            </button>
        </th>
    );
}

/**
 * The same sort choice as a menu, for phones and the card layout where there are no headings. The list floats
 * above the page like the other dropdowns, so the card around the toolbar never clips it.
 */
export function SortSelect({
    fields,
    order,
    cards,
}: {
    fields: { field: string; label: string }[];
    order: Order;
    /** Whether the card layout is chosen; otherwise the menu only shows below the table breakpoint. */
    cards: boolean;
}) {
    const { t, dir } = useLocale();
    const button = useRef<HTMLDivElement>(null);
    const menu = useRef<HTMLUListElement>(null);
    const [open, setOpen] = useState(false);
    const [place, setPlace] = useState<CSSProperties>({});
    const current = fields.find(({ field }) => field === order.sort);
    const DirIcon = order.dir === 'asc' ? ArrowUp : ArrowDown;
    // The chosen field is already the button's label, so the menu only offers the others.
    const others = fields.filter(({ field }) => field !== order.sort);

    useLayoutEffect(() => {
        if (!open) {
            return;
        }
        const position = () => {
            const box = button.current?.getBoundingClientRect();
            if (!box) {
                return;
            }
            const gap = 4;
            const edge = 8;
            const minWidth = Math.max(box.width, 192);
            const width = Math.max(menu.current?.offsetWidth ?? 0, minWidth);
            const height = menu.current?.offsetHeight ?? 0;
            // Line up with the button's reading-start edge, then stay inside the window on either side.
            const start = dir === 'rtl' ? box.right - width : box.left;
            const left = Math.min(Math.max(start, edge), Math.max(edge, window.innerWidth - width - edge));
            // Open downward, or upward when the list wouldn't fit below and there is room above.
            const fitsBelow = box.bottom + gap + height <= window.innerHeight - edge;
            const top = fitsBelow || box.top - gap - height < edge ? box.bottom + gap : box.top - gap - height;

            setPlace({ position: 'fixed', top, left, minWidth });
        };
        const close = (event: Event) => {
            if (event.type === 'keydown' ? (event as KeyboardEvent).key === 'Escape' : true) {
                setOpen(false);
            }
        };
        position();
        window.addEventListener('resize', position);
        window.addEventListener('scroll', close, true);
        document.addEventListener('keydown', close);

        return () => {
            window.removeEventListener('resize', position);
            window.removeEventListener('scroll', close, true);
            document.removeEventListener('keydown', close);
        };
    }, [open, dir]);

    return (
        <div className={cards ? '' : 'md:hidden'}>
            <div
                ref={button}
                className="inline-flex min-h-11 items-center rounded-[10px] border border-line bg-canvas dark:bg-white/5"
            >
                <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-s-[10px] ps-3 pe-2 text-sm font-medium hover:text-brand-text"
                >
                    <ArrowUpDown aria-hidden className="size-4 text-muted" />
                    <span>{current?.label ?? t('app.sort')}</span>
                </button>
                {current && (
                    <button
                        type="button"
                        aria-label={t('app.sort_reverse')}
                        title={t('app.sort_reverse')}
                        onClick={() => sortBy(current.field, order.dir === 'asc' ? 'desc' : 'asc')}
                        className="inline-flex min-h-11 items-center rounded-e-[10px] border-s border-line px-2.5 text-brand-text hover:bg-line/60"
                    >
                        <DirIcon aria-hidden className="size-4" />
                    </button>
                )}
            </div>
            {open &&
                createPortal(
                    <>
                        <div className="fixed inset-0 z-40" onMouseDown={() => setOpen(false)} />
                        <ul
                            ref={menu}
                            role="listbox"
                            aria-label={t('app.sort')}
                            dir={dir}
                            style={place}
                            className="z-50 rounded-xl border border-line bg-surface p-1 shadow-lg"
                        >
                            {others.map(({ field, label }) => (
                                <li
                                    key={field}
                                    role="option"
                                    aria-selected={false}
                                    onClick={() => {
                                        setOpen(false);
                                        sortBy(field, current ? order.dir : 'asc');
                                    }}
                                    className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 py-1.5 text-sm hover:bg-canvas dark:hover:bg-white/5"
                                >
                                    {label}
                                </li>
                            ))}
                        </ul>
                    </>,
                    document.body,
                )}
        </div>
    );
}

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

/** Like `rowLink`, for a row or card that opens a dialog instead of a page. */
export function rowAction(open: () => void) {
    return {
        className: 'cursor-pointer',
        onClick: (event: MouseEvent) => {
            if ((event.target as HTMLElement).closest(interactive) || window.getSelection()?.toString()) {
                return;
            }
            open();
        },
    };
}

/** A table row in the template's list style; with `href` the whole row is clickable. */
export function Row({ href, onOpen, children }: { href?: string | null; onOpen?: () => void; children: ReactNode }) {
    const link = onOpen ? rowAction(onOpen) : rowLink(href);

    return (
        <tr onClick={link.onClick} className={`hover:bg-canvas/60 dark:hover:bg-white/[0.03] ${link.className}`}>
            {children}
        </tr>
    );
}

/** A list entry on phones (and on desktop when cards are chosen); with `href` the whole card is clickable. */
export function ItemCard({
    children,
    href,
    onOpen,
}: {
    children: ReactNode;
    href?: string | null;
    onOpen?: () => void;
}) {
    const link = onOpen ? rowAction(onOpen) : rowLink(href);

    return (
        <article
            onClick={link.onClick}
            className={`grid grid-cols-1 gap-2 rounded-xl border border-line px-4 py-3 ${href || onOpen ? 'transition-shadow hover:shadow-md' : ''} ${link.className}`}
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
