import { Head, Link, router, usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';

import { type TranslationKey, useLocale } from '@/lib/i18n';
import type { Permission } from '@/types';

const navigation: { href: string; label: TranslationKey; permission?: Permission }[] = [
    { href: '/', label: 'app.dashboard' },
    { href: '/customers', label: 'app.customers', permission: 'customers.view' },
    { href: '/products', label: 'app.products', permission: 'products.view' },
    { href: '/settings/company', label: 'app.company', permission: 'tenant.manage_settings' },
    { href: '/settings/members', label: 'app.members', permission: 'tenant.manage_members_roles' },
    { href: '/settings/roles', label: 'app.roles', permission: 'tenant.manage_members_roles' },
];

export default function AppLayout({ title, children }: { title: string; children: ReactNode }) {
    const { props, url } = usePage();
    const { t } = useLocale();
    const [open, setOpen] = useState(false);

    useDocumentDirection();

    const links = navigation.filter((item) => !item.permission || props.permissions.includes(item.permission));
    const isActive = (href: string) => (href === '/' ? url === '/' : url.startsWith(href));

    const nav = (
        <nav className="grid gap-1">
            {links.map((item) => (
                <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${isActive(item.href) ? 'bg-brand/10 text-brand' : 'text-ink hover:bg-surface'}`}
                >
                    {t(item.label)}
                </Link>
            ))}
        </nav>
    );

    return (
        <>
            <Head title={title} />

            <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
                <div className="mx-auto flex min-h-14 max-w-6xl items-center gap-3 px-4">
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="-ms-2 inline-flex size-11 items-center justify-center rounded-lg lg:hidden"
                        aria-label={t('app.menu')}
                    >
                        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>

                    <TenantSwitcher />

                    <div className="ms-auto flex items-center gap-2">
                        <span className="hidden text-sm text-muted sm:inline">{props.auth?.name}</span>
                        <button
                            type="button"
                            onClick={() => router.post('/logout')}
                            className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface"
                        >
                            {t('app.logout')}
                        </button>
                    </div>
                </div>
            </header>

            {open && (
                <div className="fixed inset-0 z-30 lg:hidden">
                    <button
                        type="button"
                        aria-label={t('app.close')}
                        className="absolute inset-0 bg-ink/30"
                        onClick={() => setOpen(false)}
                    />
                    <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw] bg-white p-4 shadow-xl">{nav}</aside>
                </div>
            )}

            <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6">
                <aside className="hidden w-56 shrink-0 lg:block">{nav}</aside>
                <main className="min-w-0 flex-1">
                    <h1 className="mb-4 text-xl font-semibold">{title}</h1>
                    <Flash />
                    <div className="grid gap-4">{children}</div>
                </main>
            </div>
        </>
    );
}

function TenantSwitcher() {
    const { tenant, tenants } = usePage().props;
    const { t } = useLocale();

    if (tenants.length < 2) {
        return <span className="truncate font-semibold">{tenant?.name}</span>;
    }

    return (
        <select
            aria-label={t('app.switch_company')}
            value={tenant?.id}
            onChange={(event) => router.put('/current-tenant', { tenant_id: Number(event.target.value) })}
            className="min-h-11 max-w-56 truncate rounded-lg border border-line bg-white px-2 font-semibold"
        >
            {tenants.map((option) => (
                <option key={option.id} value={option.id}>
                    {option.name}
                </option>
            ))}
        </select>
    );
}

function Flash() {
    const { flash } = usePage();
    const { t } = useLocale();

    if (typeof flash.status !== 'string') {
        return null;
    }

    return (
        <p role="status" className="mb-4 rounded-lg border border-brand/20 bg-brand/5 px-4 py-3 text-sm text-brand">
            {t(`flash.${flash.status}` as TranslationKey)}
        </p>
    );
}

export function useDocumentDirection() {
    const { locale, dir } = useLocale();

    useEffect(() => {
        document.documentElement.lang = locale;
        document.documentElement.dir = dir;
    }, [locale, dir]);
}
