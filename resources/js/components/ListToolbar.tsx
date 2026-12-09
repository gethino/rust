import { Form, Link } from '@inertiajs/react';
import { MoreHorizontal, Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { useLocale } from '@/lib/i18n';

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

    return (
        <div className="flex flex-wrap items-center gap-3 p-4">
            <Form action={action} method="get" className="relative min-w-0 flex-1 basis-64">
                {Object.entries(keep).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                ))}
                <Search
                    aria-hidden
                    className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted"
                />
                <input
                    type="search"
                    name="q"
                    defaultValue={query}
                    placeholder={placeholder}
                    aria-label={t('app.search')}
                    className="block min-h-11 w-full rounded-[10px] border border-line bg-canvas ps-10 pe-3.5 text-base outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 dark:bg-white/5"
                />
            </Form>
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
