import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import {
    ChartSpline,
    CircleDollarSign,
    House,
    type LucideIcon,
    Package,
    Plus,
    ReceiptText,
    Users,
    Wallet,
} from 'lucide-react';

import { Card, EmptyState, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';

interface Props {
    /** Null when the member may not view that list. */
    customers: number | null;
    products: number | null;
}

const tones = {
    brand: 'bg-brand-soft text-brand-text',
    info: 'bg-info-soft text-info-text',
    warning: 'bg-warning-soft text-warning-text',
    danger: 'bg-danger-soft text-danger-text',
};

export default function Dashboard({ customers, products }: Props) {
    const { auth, tenant, permissions } = usePage().props;
    const { t } = useLocale();
    const money = (dirhams: number) => (
        <>
            <Ltr>{formatMoney(dirhams)}</Ltr> <span className="text-base font-semibold">{t('app.currency')}</span>
        </>
    );

    return (
        <AppLayout title={t('app.dashboard')} headerless>
            <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-brand to-[#0f6b41] p-5 text-white sm:p-8">
                <div className="flex items-start gap-4">
                    <span className="hidden size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 sm:inline-flex">
                        <House aria-hidden className="size-7" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-xl font-bold sm:text-2xl">
                            {t('app.welcome', { name: auth?.name ?? '' })}
                        </h2>
                        <p className="mt-1 text-white/85">{t('app.welcome_body', { company: tenant?.name ?? '' })}</p>
                        <div className="mt-5 flex flex-wrap gap-2">
                            {permissions.includes('customers.manage') && (
                                <BannerLink href="/customers/create" label={t('customers.new')} />
                            )}
                            {permissions.includes('products.manage') && (
                                <BannerLink href="/products/create" label={t('products.new')} />
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {customers !== null && (
                    <Stat icon={Users} tone="info" label={t('dashboard.customers')} href="/customers">
                        <Ltr>{customers}</Ltr>
                    </Stat>
                )}
                {products !== null && (
                    <Stat icon={Package} tone="warning" label={t('dashboard.products')} href="/products">
                        <Ltr>{products}</Ltr>
                    </Stat>
                )}
                <Stat icon={ReceiptText} tone="brand" label={t('dashboard.invoiced')}>
                    {money(0)}
                </Stat>
                <Stat icon={Wallet} tone="danger" label={t('dashboard.outstanding')}>
                    {money(0)}
                </Stat>
            </div>

            <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                    <Card title={t('dashboard.sales')} icon={ChartSpline}>
                        <p className="-mt-2 text-sm text-muted">{t('dashboard.sales_subtitle')}</p>
                        <p className="mt-4 text-3xl font-bold">{money(0)}</p>
                        <EmptyChart note={t('dashboard.no_figures')} />
                    </Card>
                </div>

                <Card title={t('dashboard.breakdown')} icon={CircleDollarSign}>
                    <ul className="grid gap-3">
                        {(
                            [
                                ['dashboard.invoiced', 'bg-brand'],
                                ['dashboard.collected', 'bg-info-text'],
                                ['dashboard.outstanding', 'bg-warning-text'],
                                ['dashboard.expenses', 'bg-danger'],
                            ] as const
                        ).map(([label, dot]) => (
                            <li
                                key={label}
                                className="flex min-h-14 items-center gap-3 rounded-xl bg-canvas px-4 dark:bg-white/5"
                            >
                                <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />
                                <span className="flex-1 text-sm font-medium">{t(label)}</span>
                                <span className="font-bold">{money(0)}</span>
                            </li>
                        ))}
                    </ul>
                </Card>
            </div>

            <Card title={t('dashboard.recent')} icon={ReceiptText}>
                <EmptyState icon={ReceiptText}>{t('dashboard.no_invoices')}</EmptyState>
            </Card>
        </AppLayout>
    );
}

function BannerLink({ href, label }: { href: string; label: string }) {
    return (
        <Link
            href={href}
            className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-white px-4 text-sm font-semibold text-brand-strong hover:bg-white/90"
        >
            <Plus aria-hidden className="size-4" />
            {label}
        </Link>
    );
}

function Stat({
    icon: Icon,
    tone,
    label,
    href,
    children,
}: {
    icon: LucideIcon;
    tone: keyof typeof tones;
    label: string;
    href?: string;
    children: ReactNode;
}) {
    const body = (
        <>
            <span className={`inline-flex size-10 items-center justify-center rounded-xl sm:size-12 ${tones[tone]}`}>
                <Icon aria-hidden className="size-5 sm:size-6" />
            </span>
            <p className="mt-3 text-xl font-bold sm:mt-4 sm:text-3xl">{children}</p>
            <p className="mt-1 text-sm text-muted">{label}</p>
        </>
    );
    const card = 'block rounded-2xl border border-line bg-surface p-4 sm:p-5';

    return href ? (
        <Link href={href} className={`${card} transition-shadow hover:shadow-md`}>
            {body}
        </Link>
    ) : (
        <div className={card}>{body}</div>
    );
}

/** Grid lines with a flat baseline until there are invoices to plot. */
function EmptyChart({ note }: { note: string }) {
    return (
        <div className="relative mt-4 h-56">
            <svg
                aria-hidden
                className="absolute inset-0 size-full text-line"
                preserveAspectRatio="none"
                viewBox="0 0 100 100"
            >
                {[0, 25, 50, 75].map((y) => (
                    <line
                        key={y}
                        x1="0"
                        x2="100"
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        strokeDasharray="2 2"
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
                <line
                    x1="0"
                    x2="100"
                    y1="99"
                    y2="99"
                    stroke="var(--color-brand)"
                    strokeWidth="2.5"
                    vectorEffect="non-scaling-stroke"
                />
            </svg>
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
                <span className="rounded-full bg-surface px-4 py-2">{note}</span>
            </p>
        </div>
    );
}
