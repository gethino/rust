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

import { StatusBadge } from '@/components/InvoiceList';
import { Card, EmptyState, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { InvoiceRow } from '@/types';

interface Monthly {
    /** `YYYY-MM` */
    month: string;
    total: number;
}

interface Props {
    /** Null when the member may not view that list. */
    customers: number | null;
    products: number | null;
    invoices: {
        invoiced_month: number;
        outstanding: number;
        /** Zero for members who may not view payments. */
        collected_month: number;
        monthly: Monthly[];
        recent: InvoiceRow[];
    } | null;
}

const tones = {
    brand: 'bg-brand-soft text-brand-text',
    info: 'bg-info-soft text-info-text',
    warning: 'bg-warning-soft text-warning-text',
    danger: 'bg-danger-soft text-danger-text',
};

export default function Dashboard({ customers, products, invoices }: Props) {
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
                            {permissions.includes('invoices.create_edit') && (
                                <BannerLink href="/invoices/create" label={t('invoices.new')} />
                            )}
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
                {invoices && (
                    <>
                        <Stat icon={ReceiptText} tone="brand" label={t('dashboard.invoiced')} href="/invoices">
                            {money(invoices.invoiced_month)}
                        </Stat>
                        <Stat
                            icon={Wallet}
                            tone="danger"
                            label={t('dashboard.outstanding')}
                            href="/invoices?status=final"
                        >
                            {money(invoices.outstanding)}
                        </Stat>
                    </>
                )}
            </div>

            {invoices && (
                <>
                    <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                        <div className="lg:col-span-2">
                            <Card title={t('dashboard.sales')} icon={ChartSpline}>
                                <p className="-mt-2 text-sm text-muted">{t('dashboard.sales_subtitle')}</p>
                                <p className="mt-4 text-3xl font-bold">
                                    {money(invoices.monthly.reduce((sum, month) => sum + month.total, 0))}
                                </p>
                                <MonthlyChart months={invoices.monthly} />
                            </Card>
                        </div>

                        <Card title={t('dashboard.breakdown')} icon={CircleDollarSign}>
                            <ul className="grid gap-3">
                                {(
                                    [
                                        ['dashboard.invoiced', 'bg-brand', invoices.invoiced_month],
                                        ...(permissions.includes('payments.view')
                                            ? [
                                                  [
                                                      'dashboard.collected',
                                                      'bg-info-text',
                                                      invoices.collected_month,
                                                  ] as const,
                                              ]
                                            : []),
                                        ['dashboard.outstanding', 'bg-warning-text', invoices.outstanding],
                                        ['dashboard.expenses', 'bg-danger', 0],
                                    ] as const
                                ).map(([label, dot, amount]) => (
                                    <li
                                        key={label}
                                        className="flex min-h-14 items-center gap-3 rounded-xl bg-canvas px-4 dark:bg-white/5"
                                    >
                                        <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />
                                        <span className="flex-1 text-sm font-medium">{t(label)}</span>
                                        <span className="font-bold">{money(amount)}</span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </div>

                    <Card
                        title={t('dashboard.recent')}
                        icon={ReceiptText}
                        actions={
                            <Link
                                href="/invoices"
                                className="inline-flex min-h-11 items-center text-sm font-medium text-brand-text hover:underline"
                            >
                                {t('dashboard.all_invoices')}
                            </Link>
                        }
                    >
                        {invoices.recent.length === 0 ? (
                            <EmptyState icon={ReceiptText}>{t('dashboard.no_invoices')}</EmptyState>
                        ) : (
                            <ul className="-my-1 grid">
                                {invoices.recent.map((invoice) => (
                                    <li key={invoice.id} className="border-b border-line last:border-b-0">
                                        <Link
                                            href={`/invoices/${invoice.id}`}
                                            className="flex min-h-14 items-center gap-3 py-2 hover:text-brand-text"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate font-semibold">{invoice.customer_name}</p>
                                                <p className="text-xs text-muted">
                                                    <Ltr>{invoice.number}</Ltr> · <Ltr>{invoice.issue_date}</Ltr>
                                                </p>
                                            </div>
                                            <StatusBadge status={invoice.status} />
                                            <span className="font-bold">
                                                <Ltr>{formatMoney(invoice.total_amount)}</Ltr>
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </>
            )}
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

/** Bars for each month's invoiced total, scaled to the busiest month. */
function MonthlyChart({ months }: { months: Monthly[] }) {
    const { t, locale } = useLocale();
    const peak = Math.max(...months.map((month) => month.total), 0);
    const width = 100 / Math.max(months.length, 1);
    const name = (month: string) => {
        const [year, number] = month.split('-').map(Number);

        return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
            new Date(Date.UTC(year, number - 1, 1)),
        );
    };

    return (
        <figure className="mt-4">
            <div className="relative h-56">
                <svg
                    role="img"
                    aria-label={t('dashboard.sales_subtitle')}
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
                    {months.map((month, index) => {
                        const height = peak === 0 ? 0 : (month.total / peak) * 96;

                        return (
                            <rect
                                key={month.month}
                                x={index * width + width * 0.2}
                                y={100 - height}
                                width={width * 0.6}
                                height={height}
                                fill="var(--color-brand)"
                                opacity={index === months.length - 1 ? 1 : 0.55}
                            >
                                <title>{`${name(month.month)}: ${formatMoney(month.total)} ${t('app.currency')}`}</title>
                            </rect>
                        );
                    })}
                    <line
                        x1="0"
                        x2="100"
                        y1="99.5"
                        y2="99.5"
                        stroke="var(--color-brand)"
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>
                {peak === 0 && (
                    <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
                        <span className="rounded-full bg-surface px-4 py-2">{t('dashboard.no_figures')}</span>
                    </p>
                )}
            </div>
            {/* The SVG's x axis runs left to right in both languages, so the labels must too. */}
            <figcaption dir="ltr" className="mt-2 flex text-center text-xs text-muted">
                {months.map((month) => (
                    <span key={month.month} className="flex-1 truncate">
                        {name(month.month)}
                    </span>
                ))}
            </figcaption>
        </figure>
    );
}
