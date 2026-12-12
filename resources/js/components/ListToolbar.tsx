import { Link, router } from '@inertiajs/react';
import { MoreHorizontal, Search } from 'lucide-react';
import { type CompositionEvent, type ChangeEvent, type FormEvent, type ReactNode, useEffect, useRef } from 'react';

import { useLocale } from '@/lib/i18n';

/** Wait for a pause in typing before asking the server, so a word costs one request, not one per letter. */
const typingPause = 300;
/** A search stays remembered for the list this long; after it, coming back shows the full list again. */
const rememberFor = 15 * 60 * 1000;

const memoryKey = (action: string) => `lists.search:${action}`;

function remember(action: string, term: string) {
    try {
        if (term) {
            sessionStorage.setItem(memoryKey(action), JSON.stringify({ term, at: Date.now() }));
        } else {
            sessionStorage.removeItem(memoryKey(action));
        }
    } catch {
        // Storage can be refused; the URL still carries the search.
    }
}

/** True when this list's remembered search has gone stale (and forgets it). */
function expired(action: string) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(memoryKey(action)) ?? 'null') as { at: number } | null;
        if (saved && Date.now() - saved.at > rememberFor) {
            sessionStorage.removeItem(memoryKey(action));

            return true;
        }
    } catch {
        // Unreadable memory counts as nothing remembered.
    }

    return false;
}

/**
 * Searches as you type. Requests wait for a typing pause, skip one-letter terms, and replace the history entry,
 * so Back returns to the list with its search in the URL rather than stepping through every keystroke.
 */
function useLiveSearch(action: string, query: string, keep: Record<string, string>) {
    const input = useRef<HTMLInputElement>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const composing = useRef(false);
    const sent = useRef(query.trim());
    const keepRef = useRef(keep);
    keepRef.current = keep;

    const visit = (term: string) => {
        window.clearTimeout(timer.current);
        term = term.trim();
        if (term === sent.current) {
            return;
        }
        sent.current = term;
        remember(action, term);
        router.get(
            action,
            { ...keepRef.current, ...(term ? { q: term } : {}) },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    useEffect(() => {
        // A search left in the URL for longer than it is remembered (a stale tab restored) is dropped.
        if (query && expired(action)) {
            sent.current = '';
            router.get(action, keepRef.current, { preserveState: true, preserveScroll: true, replace: true });
        } else {
            remember(action, query.trim());
        }

        return () => window.clearTimeout(timer.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [action]);

    return {
        input,
        startComposing: () => {
            composing.current = true;
        },
        change: (event: ChangeEvent<HTMLInputElement> | CompositionEvent<HTMLInputElement>) => {
            if (event.type === 'compositionend') {
                composing.current = false;
            } else if (composing.current) {
                return;
            }
            const term = event.currentTarget.value.trim();
            window.clearTimeout(timer.current);
            // One letter matches too much to be worth a query; clearing the box restores the full list at once.
            if (term.length === 1) {
                return;
            }
            timer.current = setTimeout(() => visit(term), term ? typingPause : 0);
        },
        submit: (event: FormEvent) => {
            event.preventDefault();
            visit(input.current?.value ?? '');
        },
    };
}

/** Search box and a two-way list switch shared by the catalog lists. */
export function ListToolbar({
    action,
    query,
    placeholder,
    tabs,
    primaryTabs,
    keep,
    children,
}: {
    action: string;
    query: string;
    placeholder: string;
    tabs: { label: string; href: string; active: boolean }[];
    /** How many tabs phones show before the rest move under a three-dots menu. */
    primaryTabs?: number;
    /** Query parameters a search keeps, such as the selected tab. */
    keep: Record<string, string>;
    /** Extra controls at the end, such as the layout switch. */
    children?: ReactNode;
}) {
    const { t } = useLocale();
    const search = useLiveSearch(action, query, keep);

    return (
        <div className="flex flex-wrap items-center gap-3 p-4">
            <form action={action} method="get" onSubmit={search.submit} className="relative min-w-0 flex-1 basis-64">
                {Object.entries(keep).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                ))}
                <Search
                    aria-hidden
                    className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted"
                />
                {/* Uncontrolled: the server's reply never rewrites the text, so the caret can't jump while typing. */}
                <input
                    ref={search.input}
                    type="search"
                    name="q"
                    defaultValue={query}
                    onChange={search.change}
                    onCompositionStart={search.startComposing}
                    onCompositionEnd={search.change}
                    placeholder={placeholder}
                    aria-label={t('app.search')}
                    autoComplete="off"
                    className="block min-h-11 w-full rounded-[10px] border border-line bg-canvas ps-10 pe-3.5 text-base outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 dark:bg-white/5"
                />
            </form>
            <Tabs tabs={tabs} primary={primaryTabs} />
            {children}
        </div>
    );
}

const tabClass = (active: boolean, padding: string) =>
    `inline-flex min-h-10 flex-1 items-center justify-center rounded-lg ${padding} text-sm font-medium whitespace-nowrap ${active ? 'bg-surface text-brand-text shadow-sm' : 'text-muted hover:text-ink'}`;

const track =
    'flex max-w-full flex-auto rounded-[10px] border border-line bg-canvas p-0.5 sm:flex-none dark:bg-white/5';

/**
 * A segmented row of links, such as list filters. With `primary`, phones show only that many tabs (plus the
 * current one) and keep the rest under a three-dots menu.
 */
export function Tabs({
    tabs,
    preserveScroll = false,
    primary,
}: {
    tabs: { label: string; href: string; active: boolean }[];
    preserveScroll?: boolean;
    primary?: number;
}) {
    const { t } = useLocale();
    const link = (tab: (typeof tabs)[number], padding: string) => (
        <Link
            key={tab.href}
            href={tab.href}
            preserveScroll={preserveScroll}
            aria-current={tab.active ? 'page' : undefined}
            className={tabClass(tab.active, padding)}
        >
            {tab.label}
        </Link>
    );
    const all = (
        <nav className={`${track} overflow-x-auto ${primary ? 'max-sm:hidden' : ''}`}>
            {tabs.map((tab) => link(tab, 'px-4'))}
        </nav>
    );
    if (primary === undefined) {
        return all;
    }

    const shown = tabs.filter((tab, index) => index < primary || tab.active);
    const hidden = tabs.filter((tab) => !shown.includes(tab));

    return (
        <>
            {all}
            <nav className={`${track} sm:hidden`}>
                {shown.map((tab) => link(tab, 'px-3'))}
                {hidden.length > 0 && (
                    <details
                        className="relative"
                        onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) {
                                event.currentTarget.open = false;
                            }
                        }}
                    >
                        <summary
                            aria-label={t('app.more')}
                            title={t('app.more')}
                            className="flex min-h-10 cursor-pointer list-none items-center rounded-lg px-3 text-muted hover:text-ink [&::-webkit-details-marker]:hidden"
                        >
                            <MoreHorizontal aria-hidden className="size-5" />
                        </summary>
                        <div className="absolute end-0 top-full z-20 mt-2 grid min-w-40 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                            {hidden.map((tab) => (
                                <Link
                                    key={tab.href}
                                    href={tab.href}
                                    preserveScroll={preserveScroll}
                                    onClick={(event) => {
                                        event.currentTarget.closest('details')!.open = false;
                                    }}
                                    className="flex min-h-11 items-center rounded-xl px-3 text-sm text-ink/80 hover:bg-canvas hover:text-ink"
                                >
                                    {tab.label}
                                </Link>
                            ))}
                        </div>
                    </details>
                )}
            </nav>
        </>
    );
}
