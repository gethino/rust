import { Link, usePage } from '@inertiajs/react';
import { Building2, History, type LucideIcon, Ruler, ShieldCheck, UserCog } from 'lucide-react';
import type { ComponentProps } from 'react';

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
    { href: '/settings/units', label: 'units.title', icon: Ruler, permission: 'products.manage' },
    { href: '/settings/members', label: 'app.members', icon: UserCog, permission: 'tenant.manage_members_roles' },
    { href: '/settings/roles', label: 'app.roles', icon: ShieldCheck, permission: 'tenant.manage_members_roles' },
    { href: '/settings/activity', label: 'app.activity', icon: History, permission: 'tenant.manage_settings' },
];

/** A settings page: the usual page with the settings sections beside it (above it on phones). */
export default function SettingsLayout({ children, parent, ...page }: ComponentProps<typeof AppLayout>) {
    const { url, props } = usePage();
    const { t } = useLocale();
    const path = url.split('?')[0];
    const allowed = sections.filter((section) => props.permissions.includes(section.permission));

    return (
        <AppLayout parent={parent ?? { label: t('app.settings'), href: '/settings' }} {...page}>
            <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6">
                <nav
                    aria-label={t('app.settings')}
                    className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-2 lg:sticky lg:top-22 lg:grid lg:overflow-visible"
                >
                    {allowed.map((section) => {
                        const active = path.startsWith(section.href);

                        return (
                            <Link
                                key={section.href}
                                href={section.href}
                                aria-current={active ? 'page' : undefined}
                                className={`flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm whitespace-nowrap transition-colors ${active ? 'bg-brand-soft font-semibold text-brand-text' : 'text-ink/80 hover:bg-canvas hover:text-ink'}`}
                            >
                                <section.icon aria-hidden className="size-4.5 shrink-0" />
                                {t(section.label)}
                            </Link>
                        );
                    })}
                </nav>
                <div className="grid min-w-0 gap-4 sm:gap-6">{children}</div>
            </div>
        </AppLayout>
    );
}
