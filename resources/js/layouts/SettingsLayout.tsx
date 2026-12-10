import { Link, usePage } from '@inertiajs/react';
import { Building2, History, type LucideIcon, MoreHorizontal, Puzzle, Ruler, ShieldCheck, UserCog } from 'lucide-react';
import { type ComponentProps, useLayoutEffect, useRef, useState } from 'react';

import AppLayout from '@/layouts/AppLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import type { Permission } from '@/types';

interface Section {
    href: string;
    label: TranslationKey;
    icon: LucideIcon;
    permission: Permission;
}

/** Everything a company manages about itself, in one place. Keep in step with `settings::show`'s redirect order. */
const sections: Section[] = [
    { href: '/settings/company', label: 'app.company', icon: Building2, permission: 'tenant.manage_settings' },
    { href: '/settings/modules', label: 'app.modules', icon: Puzzle, permission: 'tenant.manage_modules' },
    { href: '/settings/units', label: 'units.tab', icon: Ruler, permission: 'products.manage' },
    { href: '/settings/members', label: 'app.members', icon: UserCog, permission: 'tenant.manage_members_roles' },
    { href: '/settings/roles', label: 'app.roles', icon: ShieldCheck, permission: 'tenant.manage_members_roles' },
    { href: '/settings/activity', label: 'app.activity', icon: History, permission: 'tenant.manage_settings' },
];

const link = (active: boolean) =>
    `flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm whitespace-nowrap transition-colors ${active ? 'bg-brand-soft font-semibold text-brand-text' : 'text-ink/80 hover:bg-canvas hover:text-ink'}`;

/** A settings page: the usual page with the settings sections beside it (above it on phones, where what doesn't fit moves into a "more" menu). */
export default function SettingsLayout({ children, parent, ...page }: ComponentProps<typeof AppLayout>) {
    const { url, props } = usePage();
    const { t } = useLocale();
    const path = url.split('?')[0];
    const allowed = sections.filter((section) => props.permissions.includes(section.permission));
    const activeIndex = allowed.findIndex((section) => path.startsWith(section.href));

    const row = useRef<HTMLDivElement>(null);
    const ruler = useRef<HTMLDivElement>(null);
    const [fit, setFit] = useState(allowed.length);

    // Count how many sections fit beside the "more" button, measured against an invisible copy of the full row.
    useLayoutEffect(() => {
        const measure = () => {
            if (!row.current || !ruler.current) {
                return;
            }
            if (getComputedStyle(row.current).display === 'grid') {
                return setFit(allowed.length);
            }
            const widths = [...ruler.current.children].map((child) => (child as HTMLElement).offsetWidth + 4);
            const total = widths.reduce((sum, width) => sum + width, 0);
            const room = row.current.clientWidth;
            if (total <= room) {
                return setFit(allowed.length);
            }
            let used = 48;
            let count = 0;
            for (const width of widths) {
                if (used + width > room) {
                    break;
                }
                used += width;
                count++;
            }
            setFit(Math.max(count, 1));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(row.current!);

        return () => observer.disconnect();
    }, [allowed.length, path]);

    // The section you are on always stays visible, taking the last slot when it would have been hidden.
    const order = allowed.map((_, index) => index);
    if (activeIndex >= fit && fit > 0) {
        order.splice(activeIndex, 1);
        order.splice(fit - 1, 0, activeIndex);
    }
    const shown = order.slice(0, fit).map((index) => allowed[index]);
    const hidden = order.slice(fit).map((index) => allowed[index]);

    const item = (section: Section, key?: string) => (
        <Link
            key={key ?? section.href}
            href={section.href}
            aria-current={path.startsWith(section.href) ? 'page' : undefined}
            className={link(path.startsWith(section.href))}
        >
            <section.icon aria-hidden className="size-4.5 shrink-0" />
            {t(section.label)}
        </Link>
    );

    return (
        <AppLayout parent={parent ?? { label: t('app.settings'), href: '/settings' }} {...page}>
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6">
                <nav
                    aria-label={t('app.settings')}
                    className="relative rounded-2xl border border-line bg-surface p-2 lg:sticky lg:top-[calc(5.5rem+var(--banner-h,0px))]"
                >
                    <div ref={row} className="flex gap-1 lg:grid">
                        {shown.map((section) => item(section))}
                        {hidden.length > 0 && (
                            <details
                                className="group relative ms-auto"
                                onBlur={(event) => {
                                    if (!event.currentTarget.contains(event.relatedTarget)) {
                                        event.currentTarget.open = false;
                                    }
                                }}
                            >
                                <summary
                                    aria-label={t('app.more')}
                                    className="flex min-h-11 cursor-pointer list-none items-center rounded-xl px-3 text-ink/80 hover:bg-canvas hover:text-ink [&::-webkit-details-marker]:hidden"
                                >
                                    <MoreHorizontal aria-hidden className="size-5" />
                                </summary>
                                <div className="absolute end-0 top-full z-20 mt-2 grid min-w-48 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                                    {hidden.map((section) => item(section))}
                                </div>
                            </details>
                        )}
                    </div>
                    <div
                        ref={ruler}
                        aria-hidden
                        className="pointer-events-none invisible absolute flex h-0 gap-1 overflow-hidden"
                    >
                        {allowed.map((section) => (
                            <span key={section.href} className={link(false)}>
                                <section.icon className="size-4.5 shrink-0" />
                                {t(section.label)}
                            </span>
                        ))}
                    </div>
                </nav>
                <div className="grid min-w-0 gap-4 sm:gap-6">{children}</div>
            </div>
        </AppLayout>
    );
}
