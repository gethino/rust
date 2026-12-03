import { Form, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { Button, Input } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

/** Search box, a two-way list switch and the "new" action shared by the catalog lists. */
export function ListToolbar({
    action,
    query,
    placeholder,
    tabs,
    keep,
    create,
}: {
    action: string;
    query: string;
    placeholder: string;
    tabs: { label: string; href: string; active: boolean }[];
    /** Query parameters a search keeps, such as the selected tab. */
    keep: Record<string, string>;
    create?: ReactNode;
}) {
    const { t } = useLocale();

    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-3">
                <nav className="flex rounded-lg border border-line bg-white p-1">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            aria-current={tab.active ? 'page' : undefined}
                            className={`inline-flex min-h-11 items-center rounded-md px-4 text-sm font-medium ${tab.active ? 'bg-brand text-brand-ink' : 'text-muted'}`}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </nav>
                <div className="ms-auto">{create}</div>
            </div>
            <Form action={action} method="get" className="flex gap-2">
                {Object.entries(keep).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                ))}
                <Input
                    type="search"
                    name="q"
                    defaultValue={query}
                    placeholder={placeholder}
                    aria-label={t('app.search')}
                />
                <Button variant="secondary">{t('app.search')}</Button>
            </Form>
        </div>
    );
}
