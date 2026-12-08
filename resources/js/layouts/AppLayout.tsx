import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Building2,
    ChartPie,
    ChevronLeft,
    ChevronsUpDown,
    CircleCheck,
    History,
    KeyRound,
    LayoutDashboard,
    LogOut,
    type LucideIcon,
    Menu,
    Moon,
    Package,
    ReceiptText,
    ShieldCheck,
    Sun,
    UserCog,
    Users,
    Wallet,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

import { IconButton, IconLink } from '@/components/ui';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import type { Permission } from '@/types';

interface NavItem {
    href: string;
    label: TranslationKey;
    icon: LucideIcon;
    /** Shown when the member has this permission, or any of a list. */
    permission?: Permission | Permission[];
    /** Shown only to platform super admins. */
    superAdmin?: boolean;
}

const navigation: { label: TranslationKey; items: NavItem[] }[] = [
    {
        label: 'app.platform',
        items: [
            { href: '/admin/companies', label: 'app.companies', icon: Building2, superAdmin: true },
            { href: '/admin/activity', label: 'app.activity', icon: History, superAdmin: true },
        ],
    },
    { label: 'app.overview', items: [{ href: '/', label: 'app.dashboard', icon: LayoutDashboard }] },
    {
        label: 'app.sales',
        items: [
            { href: '/invoices', label: 'app.invoices', icon: ReceiptText, permission: 'invoices.view' },
            { href: '/customers', label: 'app.customers', icon: Users, permission: 'customers.view' },
            { href: '/products', label: 'app.products', icon: Package, permission: 'products.view' },
        ],
    },
    {
        label: 'app.finance',
        items: [
            { href: '/expenses', label: 'app.expenses', icon: Wallet, permission: 'expenses.view' },
            {
                href: '/reports',
                label: 'app.reports',
                icon: ChartPie,
                permission: ['reports.view_sales', 'reports.view_profit_loss'],
            },
        ],
    },
    {
        label: 'app.settings',
        items: [
            { href: '/settings/company', label: 'app.company', icon: Building2, permission: 'tenant.manage_settings' },
            {
                href: '/settings/members',
                label: 'app.members',
                icon: UserCog,
                permission: 'tenant.manage_members_roles',
            },
            { href: '/settings/activity', label: 'app.activity', icon: History, permission: 'tenant.manage_settings' },
            {
                href: '/settings/roles',
                label: 'app.roles',
                icon: ShieldCheck,
                permission: 'tenant.manage_members_roles',
            },
        ],
    },
];

export default function AppLayout({
    title,
    subtitle,
    parent,
    actions,
    headerless = false,
    children,
}: {
    title: string;
    subtitle?: string;
    /** The list a form page belongs to, shown in the breadcrumb. */
    parent?: { label: string; href: string };
    actions?: ReactNode;
    /** Skip the page header card, for pages that open with their own banner. */
    headerless?: boolean;
    children: ReactNode;
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);

    useDocumentDirection();

    return (
        <>
            <Head title={title} />

            <aside className="fixed inset-y-0 start-0 z-30 hidden w-65 border-e border-line bg-surface lg:flex">
                <Sidebar />
            </aside>

            {open && (
                <div className="fixed inset-0 z-40 lg:hidden">
                    <button
                        type="button"
                        aria-label={t('app.close')}
                        className="absolute inset-0 bg-black/40"
                        onClick={() => setOpen(false)}
                    />
                    <aside className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] bg-surface shadow-xl">
                        <Sidebar onNavigate={() => setOpen(false)} />
                    </aside>
                </div>
            )}

            <div className="lg:ps-65">
                <ImpersonationBanner />
                <Header onMenu={() => setOpen(true)} />

                <main className="mx-auto grid max-w-7xl gap-4 p-4 sm:gap-6 lg:p-6">
                    {!headerless && <PageHeader title={title} subtitle={subtitle} parent={parent} actions={actions} />}
                    <Flash />
                    {children}
                </main>
            </div>
        </>
    );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
    const { props, url } = usePage();
    const { t } = useLocale();
    const path = url.split('?')[0];
    const isActive = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

    const groups = navigation
        .map((group) => ({
            ...group,
            items: group.items.filter((item) =>
                item.superAdmin
                    ? props.auth?.isSuperAdmin
                    : !item.permission ||
                      [item.permission].flat().some((permission) => props.permissions.includes(permission)),
            ),
        }))
        .filter((group) => group.items.length > 0);

    return (
        <div className="flex min-h-0 w-full flex-col">
            <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
                    <ReceiptText aria-hidden className="size-5" />
                </span>
                <TenantSwitcher />
            </div>

            <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
                {groups.map((group) => (
                    <div key={group.label} className="mb-4">
                        <p className="mb-1 px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">
                            {t(group.label)}
                        </p>
                        {group.items.map((item) => {
                            const active = isActive(item.href);

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={onNavigate}
                                    aria-current={active ? 'page' : undefined}
                                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors ${active ? 'bg-brand-soft font-semibold text-brand-text' : 'text-ink/80 hover:bg-canvas hover:text-ink'}`}
                                >
                                    <item.icon aria-hidden className="size-5 shrink-0" />
                                    {t(item.label)}
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </nav>

            <UserCard />
        </div>
    );
}

function TenantSwitcher() {
    const { tenant, tenants } = usePage().props;
    const { t } = useLocale();

    const name = (
        <span className="grid min-w-0 leading-tight">
            <span className="truncate font-bold">{tenant?.name ?? t('app.platform')}</span>
            <span className="text-xs font-medium text-brand-text">{t('app.tagline')}</span>
        </span>
    );

    if (tenants.length < 2) {
        return name;
    }

    return (
        <label className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[10px] pe-2 hover:bg-canvas">
            {name}
            <ChevronsUpDown aria-hidden className="ms-auto size-4 shrink-0 text-muted" />
            <select
                aria-label={t('app.switch_company')}
                value={tenant?.id}
                onChange={(event) => router.put('/current-tenant', { tenant_id: Number(event.target.value) })}
                className="absolute inset-0 cursor-pointer opacity-0"
            >
                {tenants.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.name}
                    </option>
                ))}
            </select>
        </label>
    );
}

function UserCard() {
    const { auth } = usePage().props;
    const { t } = useLocale();

    return (
        <div className="flex shrink-0 items-center gap-3 border-t border-line p-3">
            <Link
                href="/account/profile"
                className="flex min-w-0 flex-1 items-center gap-3"
                title={t('account.profile')}
            >
                <Avatar name={auth?.name ?? ''} />
                <div className="grid min-w-0 flex-1 leading-tight">
                    <span className="truncate text-sm font-semibold">{auth?.name}</span>
                    <bdi dir="ltr" className="truncate text-xs text-muted ltr:text-left rtl:text-right">
                        {auth?.email}
                    </bdi>
                </div>
            </Link>
            <IconLink icon={KeyRound} label={t('account.password')} href="/account/password" />
            <IconButton
                icon={LogOut}
                label={t('app.logout')}
                onClick={() => router.post('/logout')}
                className="rtl:[&>svg]:-scale-x-100"
            />
        </div>
    );
}

function Header({ onMenu }: { onMenu: () => void }) {
    const { auth, tenant } = usePage().props;
    const { t } = useLocale();
    const { dark, toggle } = useTheme();

    return (
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-surface/95 px-2 backdrop-blur sm:px-4 lg:px-6">
            <IconButton icon={Menu} label={t('app.menu')} onClick={onMenu} className="lg:hidden" />
            <span className="truncate font-semibold lg:hidden">{tenant?.name}</span>

            <div className="ms-auto flex items-center gap-2">
                <IconButton
                    icon={dark ? Sun : Moon}
                    label={dark ? t('app.theme_light') : t('app.theme_dark')}
                    onClick={toggle}
                />
                <span className="hidden items-center gap-3 ps-2 sm:flex">
                    <Avatar name={auth?.name ?? ''} />
                    <span className="text-sm font-semibold">{auth?.name}</span>
                </span>
            </div>
        </header>
    );
}

function Avatar({ name }: { name: string }) {
    // One letter: two Arabic initials join up and read as a word.
    const initial = name.trim().slice(0, 1);

    return (
        <span
            aria-hidden
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white"
        >
            {initial}
        </span>
    );
}

function PageHeader({
    title,
    subtitle,
    parent,
    actions,
}: {
    title: string;
    subtitle?: string;
    parent?: { label: string; href: string };
    actions?: ReactNode;
}) {
    const { t } = useLocale();
    const separator = <ChevronLeft aria-hidden className="size-3.5 text-line ltr:rotate-180" />;

    return (
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
                <nav aria-label="breadcrumb" className="mb-1 flex items-center gap-1.5 text-xs text-muted">
                    <Link href="/" className="hover:text-brand-text">
                        {t('app.dashboard')}
                    </Link>
                    {separator}
                    {parent && (
                        <>
                            <Link href={parent.href} className="hover:text-brand-text">
                                {parent.label}
                            </Link>
                            {separator}
                        </>
                    )}
                    <span className="font-semibold text-ink">{title}</span>
                </nav>
                <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
            </div>
            {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto *:flex-1 sm:*:flex-none">{actions}</div>}
        </header>
    );
}

function ImpersonationBanner() {
    const { auth, impersonating, tenant } = usePage().props;
    const { t } = useLocale();

    if (!impersonating) {
        return null;
    }

    return (
        <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 bg-warning-soft px-4 py-2 text-sm font-medium text-warning-text lg:px-6"
        >
            <span>{t('impersonation.banner', { name: auth?.name ?? '', company: tenant?.name ?? '' })}</span>
            <button
                type="button"
                onClick={() => router.delete('/impersonation')}
                className="min-h-9 rounded-lg border border-warning-text/30 px-3 font-semibold hover:bg-warning-text/10"
            >
                {t('impersonation.stop')}
            </button>
        </div>
    );
}

export function Flash() {
    const { flash } = usePage();
    const { t } = useLocale();

    if (typeof flash.status !== 'string') {
        return null;
    }

    return (
        <p
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-brand/25 bg-brand-soft px-4 py-3 text-sm font-medium text-brand-text"
        >
            <CircleCheck aria-hidden className="size-5 shrink-0" />
            {t(`flash.${flash.status}` as TranslationKey)}
        </p>
    );
}

export function useDocumentDirection() {
    const { locale, dir } = useLocale();
    const { tenant } = usePage().props;
    const brand = tenant?.brand ?? '';

    useEffect(() => {
        document.documentElement.lang = locale;
        document.documentElement.dir = dir;
    }, [locale, dir]);

    useEffect(() => {
        const root = document.documentElement;
        if (/^#[0-9a-f]{6}$/i.test(brand) && brand.toLowerCase() !== '#22b573') {
            root.dataset.brand = 'custom';
            root.style.setProperty('--brand-hex', brand);
        } else {
            delete root.dataset.brand;
            root.style.removeProperty('--brand-hex');
        }
    }, [brand]);
}
