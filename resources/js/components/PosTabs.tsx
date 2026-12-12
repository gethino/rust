import { Link, usePage } from '@inertiajs/react';
import { Landmark, ShoppingCart } from 'lucide-react';

import { useLocale } from '@/lib/i18n';

/** The register lives inside POS: selling and the day's registers are two tabs of one screen. */
export function PosTabs() {
    const { t } = useLocale();
    const { props, url } = usePage();
    const path = url.split('?')[0];
    const tabs = [
        { href: '/pos', label: t('pos.tab_sell'), icon: ShoppingCart, permission: 'pos.sell' },
        { href: '/registers', label: t('pos.tab_registers'), icon: Landmark, permission: null },
    ].filter((tab) => tab.permission === null || props.permissions.includes(tab.permission));

    return (
        <nav aria-label={t('pos.title')} className="flex gap-1 rounded-2xl border border-line bg-surface p-1">
            {tabs.map(({ href, label, icon: Icon }) => {
                const active = path.startsWith(href);

                return (
                    <Link
                        key={href}
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-[15px] transition-colors sm:flex-none ${active ? 'bg-brand-soft font-semibold text-brand-text' : 'text-ink/80 hover:bg-canvas hover:text-ink'}`}
                    >
                        <Icon aria-hidden className="size-4" />
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
