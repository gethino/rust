import { router } from '@inertiajs/react';
import { Package, ReceiptText, Search, Users, Wallet } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { StatusBadge } from '@/components/InvoiceList';
import { Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { InvoiceStatus } from '@/types';

interface Hit {
    id: number;
    title: string;
    subtitle: string | null;
    href: string;
    amount: number | null;
    status: InvoiceStatus | null;
}

type Results = Record<'invoices' | 'customers' | 'products' | 'expenses', Hit[]>;

const groups = [
    ['invoices', 'invoices.title', ReceiptText],
    ['customers', 'customers.title', Users],
    ['products', 'products.title', Package],
    ['expenses', 'expenses.title', Wallet],
] as const;

/** True while the person is typing somewhere, so a shortcut key must be left to the field. */
const typing = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** The header's search field: opens a dialog that finds invoices, customers, products and expenses. Press `/` to open. */
export function GlobalSearch() {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
            const palette = event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
            if ((slash && !typing(event.target)) || palette) {
                event.preventDefault();
                setOpen(true);
                dialog.current?.showModal();
            }
        };
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <>
            <button
                type="button"
                aria-label={t('app.search')}
                onClick={() => {
                    setOpen(true);
                    dialog.current?.showModal();
                }}
                className="flex min-h-11 items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 text-sm text-muted hover:text-ink sm:w-48 dark:bg-white/5"
            >
                <Search aria-hidden className="size-4 shrink-0" />
                <span className="hidden flex-1 truncate text-start sm:block">{t('app.search')}</span>
                <kbd className="hidden rounded-md border border-line bg-surface px-1.5 font-sans text-xs sm:block">
                    /
                </kbd>
            </button>
            <dialog
                ref={dialog}
                onClose={() => setOpen(false)}
                onClick={(event) => event.target === dialog.current && dialog.current?.close()}
                className="mx-auto mt-[12vh] mb-auto w-[min(36rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
            >
                {open && <Panel close={() => dialog.current?.close()} />}
            </dialog>
        </>
    );
}

function Panel({ close }: { close: () => void }) {
    const { t } = useLocale();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<Results | null>(null);
    const [active, setActive] = useState(0);
    const term = query.trim();

    useEffect(() => {
        if (term.length < 2) {
            setResults(null);

            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => {
            fetch(`/search?${new URLSearchParams({ q: term })}`, {
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            })
                .then((response) =>
                    response.ok ? response.json() : Promise.reject(new Error(String(response.status))),
                )
                .then((data: Results) => {
                    setResults(data);
                    setActive(0);
                })
                .catch(() => undefined);
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [term]);

    const flat = useMemo(() => (results ? groups.flatMap(([key]) => results[key]) : []), [results]);
    const go = (hit: Hit) => {
        close();
        router.visit(hit.href);
    };

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (flat.length) {
                setActive((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
            }
        } else if (event.key === 'Enter' && flat[active]) {
            event.preventDefault();
            go(flat[active]);
        }
    };

    let position = -1;

    return (
        <div className="grid max-h-[70dvh] grid-rows-[auto_minmax(0,1fr)]" onKeyDown={onKeyDown}>
            <div className="flex items-center gap-3 border-b border-line px-4">
                <Search aria-hidden className="size-5 shrink-0 text-muted" />
                <input
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('search.placeholder')}
                    aria-label={t('app.search')}
                    className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-muted"
                />
            </div>
            <div className="overflow-y-auto p-2">
                {results === null ? (
                    <p className="px-3 py-6 text-center text-sm text-muted">{t('search.hint')}</p>
                ) : flat.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-muted">{t('search.empty')}</p>
                ) : (
                    groups.map(([key, label, Icon]) =>
                        results[key].length === 0 ? null : (
                            <section key={key} className="mb-1">
                                <h3 className="px-3 pt-1.5 pb-0 text-xs font-medium text-muted">{t(label)}</h3>
                                <ul>
                                    {results[key].map((hit) => {
                                        position += 1;
                                        const index = position;

                                        return (
                                            <li key={`${key}-${hit.id}`}>
                                                <button
                                                    type="button"
                                                    onClick={() => go(hit)}
                                                    onMouseEnter={() => setActive(index)}
                                                    className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-start ${index === active ? 'bg-brand-soft' : ''}`}
                                                >
                                                    <span className="flex min-w-0 items-center gap-3">
                                                        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand-text">
                                                            <Icon aria-hidden className="size-[18px]" />
                                                        </span>
                                                        <span className="min-w-0">
                                                            <span className="block truncate font-medium">
                                                                {hit.title}
                                                            </span>
                                                            {hit.subtitle && (
                                                                <span className="block truncate text-sm text-muted">
                                                                    {hit.subtitle}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </span>
                                                    <span className="flex shrink-0 items-center gap-2 text-sm">
                                                        {hit.status && <StatusBadge status={hit.status} />}
                                                        {hit.amount ? <Money value={hit.amount} compact /> : null}
                                                    </span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ),
                    )
                )}
            </div>
        </div>
    );
}
