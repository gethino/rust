import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Building2,
    ChartPie,
    ChevronLeft,
    ChevronsUpDown,
    CircleHelp,
    FolderKanban,
    History,
    Languages,
    LayoutDashboard,
    ListChecks,
    LogOut,
    Menu,
    Moon,
    Package,
    PanelLeftClose,
    PanelLeftOpen,
    ReceiptText,
    Settings,
    ShoppingCart,
    Sun,
    type LucideIcon,
    Users,
    Wallet,
} from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';

import InstallPrompt from '@/components/InstallPrompt';
import Toasts from '@/components/Toasts';
import { ConfirmHost } from '@/components/ConfirmDialog';
import { GlobalSearch } from '@/components/GlobalSearch';
import { Select } from '@/components/Select';
import { IconButton } from '@/components/ui';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { startTour, tours } from '@/lib/tour';
import type { Permission } from '@/types';

interface NavItem {
    href: string;
    label: TranslationKey;
    icon: LucideIcon;
    /** Shown when the member has this permission, or any of a list. */
    permission?: Permission | Permission[];
    /** Another path prefix that keeps this item highlighted, for screens that live inside it. */
    also?: string;
    /** Shown only to platform super admins. */
    superAdmin?: boolean;
    /** Lets a guided tour point at this item. */
    tour?: string;
}

const navigation: { label: TranslationKey; items: NavItem[] }[] = [
    {
        label: 'app.platform',
        items: [
            { href: '/admin/companies', label: 'app.companies', icon: Building2, superAdmin: true },
            { href: '/admin/waitlist', label: 'app.waitlist', icon: ListChecks, superAdmin: true },
            { href: '/admin/activity', label: 'app.activity', icon: History, superAdmin: true },
        ],
    },
    { label: 'app.overview', items: [{ href: '/dashboard', label: 'app.dashboard', icon: LayoutDashboard }] },
    {
        label: 'app.sales',
        items: [
            { href: '/pos', label: 'app.pos', icon: ShoppingCart, permission: 'pos.sell', also: '/registers' },
            {
                href: '/invoices',
                label: 'app.invoices',
                icon: ReceiptText,
                permission: 'invoices.view',
                tour: 'nav-invoices',
            },
            { href: '/customers', label: 'app.customers', icon: Users, permission: 'customers.view' },
            { href: '/products', label: 'app.products', icon: Package, permission: 'products.view' },
            { href: '/projects', label: 'app.projects', icon: FolderKanban, permission: 'projects.view' },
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
        label: 'app.company',
        items: [
            {
                href: '/settings',
                label: 'app.settings',
                icon: Settings,
                permission: [
                    'tenant.manage_settings',
                    'tenant.manage_members_roles',
                    'tenant.manage_modules',
                    'products.manage',
                ],
            },
        ],
    },
];

export default function AppLayout({
    title,
    subtitle,
    parent,
    icon,
    actions,
    headerless = false,
    foldSidebar = false,
    children,
}: {
    title: string;
    subtitle?: string;
    /** The list a form page belongs to, shown in the breadcrumb. */
    parent?: { label: string; href: string };
    /** Shown above the title. */
    icon?: LucideIcon;
    actions?: ReactNode;
    /** Skip the page header card, for pages that open with their own banner. */
    headerless?: boolean;
    /** Open with the sidebar folded to its icons, for pages that want the room; the toggle still works for the visit. */
    foldSidebar?: boolean;
    children: ReactNode;
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [savedCollapsed, saveCollapsed] = useCollapsedSidebar();
    const [visitCollapsed, setVisitCollapsed] = useState(true);
    const collapsed = foldSidebar ? visitCollapsed : savedCollapsed;
    const setCollapsed = foldSidebar ? setVisitCollapsed : saveCollapsed;
    const { impersonating } = usePage().props;
    // The impersonation banner stays pinned on top; everything else that sticks sits just below it.
    const bannerHeight = { '--banner-h': impersonating ? '3rem' : '0px' } as CSSProperties;

    useDocumentDirection();

    return (
        <>
            <Head title={title} />
            <ConfirmHost />
            <ImpersonationBanner />

            <div className="lg:flex" style={bannerHeight}>
                <aside
                    className={`sticky top-(--banner-h) z-30 hidden h-[calc(100dvh-var(--banner-h))] shrink-0 self-start border-e border-line bg-surface transition-[width] duration-200 lg:flex ${collapsed ? 'w-18' : 'w-65'}`}
                >
                    <Sidebar collapsed={collapsed} />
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

                <div className="min-w-0 flex-1">
                    <Header
                        onMenu={() => setOpen(true)}
                        collapsed={collapsed}
                        onToggle={() => setCollapsed(!collapsed)}
                        title={title}
                        parent={parent}
                    />

                    <Toasts />

                    <main className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:gap-6 lg:p-6">
                        <InstallPrompt />
                        {!headerless && <PageHeader title={title} subtitle={subtitle} icon={icon} actions={actions} />}
                        {children}
                    </main>
                </div>
            </div>
        </>
    );
}

function Sidebar({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
    const { props, url } = usePage();
    const { t } = useLocale();
    const path = url.split('?')[0];
    const isActive = (href: string) => path.startsWith(href);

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
            <div
                className={`flex h-16 shrink-0 items-center gap-3 border-b border-line ${collapsed ? 'justify-center px-2' : 'px-4'}`}
            >
                <CompanyMark />
                {!collapsed && <TenantSwitcher />}
            </div>

            <nav className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-4">
                {groups.map((group) => (
                    <div key={group.label} className="mb-4">
                        {collapsed ? (
                            <hr aria-hidden className="mx-3 mb-2 border-line" />
                        ) : (
                            <p className="mb-1 px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">
                                {t(group.label)}
                            </p>
                        )}
                        {group.items.map((item) => {
                            const active = isActive(item.href) || (item.also !== undefined && isActive(item.also));

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={onNavigate}
                                    data-tour={item.tour}
                                    aria-current={active ? 'page' : undefined}
                                    title={collapsed ? t(item.label) : undefined}
                                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors ${collapsed ? 'justify-center' : ''} ${active ? 'bg-brand-soft font-semibold text-brand-text' : 'text-ink/80 hover:bg-canvas hover:text-ink'}`}
                                >
                                    <item.icon aria-hidden className="size-5 shrink-0" />
                                    <span className={collapsed ? 'sr-only' : undefined}>{t(item.label)}</span>
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </nav>

            <UserCard collapsed={collapsed} />
        </div>
    );
}

function CompanyMark() {
    const { tenant } = usePage().props;

    return tenant?.logo ? (
        <img
            src={tenant.logo}
            alt=""
            className="size-10 shrink-0 rounded-xl border border-line bg-paper object-contain p-1"
        />
    ) : (
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
            <ReceiptText aria-hidden className="size-5" />
        </span>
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
        <div className="min-w-0 flex-1">
            <Select
                aria-label={t('app.switch_company')}
                value={tenant?.id}
                onChange={(event) => router.put('/current-tenant', { tenant_id: Number(event.target.value) })}
                className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[10px] pe-2 text-start hover:bg-canvas"
                trigger={
                    <>
                        {name}
                        <ChevronsUpDown aria-hidden className="ms-auto size-4 shrink-0 text-muted" />
                    </>
                }
            >
                {tenants.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.name}
                    </option>
                ))}
            </Select>
        </div>
    );
}

function UserCard({ collapsed }: { collapsed: boolean }) {
    const { auth } = usePage().props;
    const { t } = useLocale();

    if (collapsed) {
        return (
            <div className="flex shrink-0 flex-col items-center gap-1 border-t border-line p-3">
                <Link
                    href="/account/profile"
                    className="inline-flex min-h-11 items-center"
                    title={t('account.profile')}
                    aria-label={t('account.profile')}
                >
                    <Avatar name={auth?.name ?? ''} />
                </Link>
                <IconButton
                    icon={LogOut}
                    label={t('app.logout')}
                    onClick={() => router.post('/logout')}
                    className="rtl:[&>svg]:-scale-x-100"
                />
            </div>
        );
    }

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
            <IconButton
                icon={LogOut}
                label={t('app.logout')}
                onClick={() => router.post('/logout')}
                className="rtl:[&>svg]:-scale-x-100"
            />
        </div>
    );
}

function Header({
    onMenu,
    collapsed,
    onToggle,
    title,
    parent,
}: {
    onMenu: () => void;
    collapsed: boolean;
    onToggle: () => void;
    title: string;
    parent?: { label: string; href: string };
}) {
    const { tenant, permissions } = usePage().props;
    const { locale, t } = useLocale();
    const { dark, toggle } = useTheme();

    return (
        <header className="sticky top-(--banner-h) z-20 flex h-16 items-center gap-2 border-b border-line bg-surface/95 px-2 backdrop-blur sm:px-4 lg:px-6">
            <IconButton icon={Menu} label={t('app.menu')} onClick={onMenu} className="lg:hidden" />
            <span className="truncate font-semibold lg:hidden">{tenant?.name}</span>
            <IconButton
                icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                label={collapsed ? t('app.sidebar_expand') : t('app.sidebar_collapse')}
                aria-expanded={!collapsed}
                onClick={onToggle}
                className="max-lg:hidden rtl:[&>svg]:-scale-x-100"
            />

            <Breadcrumb title={title} parent={parent} />

            <div className="ms-auto flex items-center gap-2">
                {tenant && <GlobalSearch />}
                {permissions.includes('invoices.create_edit') && (
                    <IconButton
                        icon={CircleHelp}
                        label={t('tour.invoice')}
                        onClick={() => void startTour(tours.invoice, t)}
                    />
                )}
                {!tenant && (
                    <IconButton
                        icon={Languages}
                        label={t('app.language')}
                        onClick={() => router.put('/locale', { locale: locale === 'ar' ? 'en' : 'ar' })}
                    />
                )}
                <IconButton
                    icon={dark ? Sun : Moon}
                    label={dark ? t('app.theme_light') : t('app.theme_dark')}
                    onClick={toggle}
                />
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

function Breadcrumb({ title, parent }: { title: string; parent?: { label: string; href: string } }) {
    const { t } = useLocale();
    const separator = <ChevronLeft aria-hidden className="size-3.5 shrink-0 text-line ltr:rotate-180" />;

    return (
        <nav aria-label="breadcrumb" className="ms-2 hidden min-w-0 items-center gap-1.5 text-sm text-muted sm:flex">
            {title !== t('app.dashboard') && (
                <>
                    <Link href="/" className="shrink-0 hover:text-brand-text">
                        {t('app.dashboard')}
                    </Link>
                    {separator}
                </>
            )}
            {parent && (
                <>
                    <Link href={parent.href} className="shrink-0 hover:text-brand-text">
                        {parent.label}
                    </Link>
                    {separator}
                </>
            )}
            <span className="truncate">{title}</span>
        </nav>
    );
}

function PageHeader({
    title,
    subtitle,
    icon: Icon,
    actions,
}: {
    title: string;
    subtitle?: string;
    icon?: LucideIcon;
    actions?: ReactNode;
}) {
    return (
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
                <div className="flex items-center gap-3">
                    {Icon && (
                        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand-text">
                            <Icon aria-hidden className="size-[18px]" />
                        </span>
                    )}
                    <div className="min-w-0">
                        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
                        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
                    </div>
                </div>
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
            className="sticky top-0 z-30 flex h-12 items-center justify-between gap-3 bg-warning-soft px-4 text-xs font-medium text-warning-text sm:text-sm lg:px-6"
        >
            <span className="min-w-0 truncate">
                {t('impersonation.banner', { name: auth?.name ?? '', company: tenant?.name ?? '' })}
            </span>
            <button
                type="button"
                onClick={() => router.delete('/impersonation')}
                className="min-h-9 shrink-0 rounded-lg border border-warning-text/30 px-3 font-semibold hover:bg-warning-text/10"
            >
                {t('impersonation.stop')}
            </button>
        </div>
    );
}

/** Whether the desktop sidebar is folded to its icons, remembered between visits. */
function useCollapsedSidebar() {
    const [collapsed, setCollapsed] = useState(() => globalThis.localStorage?.getItem('sidebar') === 'collapsed');

    return [
        collapsed,
        (next: boolean) => {
            setCollapsed(next);
            globalThis.localStorage?.setItem('sidebar', next ? 'collapsed' : 'open');
        },
    ] as const;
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
