import { Form, Link } from '@inertiajs/react';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { useLocale } from '@/lib/i18n';

/** Search box and a two-way list switch shared by the catalog lists. */
export function ListToolbar({
    action,
    query,
    placeholder,
    tabs,
    keep,
    children,
}: {
    action: string;
    query: string;
    placeholder: string;
    tabs: { label: string; href: string; active: boolean }[];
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
            <Tabs tabs={tabs} />
            {children}
        </div>
    );
}

/** A segmented row of links, such as list filters. */
export function Tabs({
    tabs,
    preserveScroll = false,
}: {
    tabs: { label: string; href: string; active: boolean }[];
    preserveScroll?: boolean;
}) {
    return (
        <nav className="flex max-w-full flex-auto overflow-x-auto rounded-[10px] border border-line bg-canvas p-0.5 sm:flex-none dark:bg-white/5">
            {tabs.map((tab) => (
                <Link
                    key={tab.href}
                    href={tab.href}
                    preserveScroll={preserveScroll}
                    aria-current={tab.active ? 'page' : undefined}
                    className={`inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-4 text-sm font-medium whitespace-nowrap ${tab.active ? 'bg-surface text-brand-text shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                    {tab.label}
                </Link>
            ))}
        </nav>
    );
}
