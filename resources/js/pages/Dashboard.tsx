import { Link, usePage } from '@inertiajs/react';
import {
    ChartPie,
    ChartSpline,
    CircleDollarSign,
    Hourglass,
    House,
    Package,
    Plus,
    ReceiptText,
    Users,
    Wallet,
} from 'lucide-react';

import { StatusBadge } from '@/components/InvoiceList';
import { Card, EmptyState, LinkButton, Ltr, Money, Stat } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMonth } from '@/lib/dates';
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
    /** This Libya month; null without expenses.view. */
    expenses_month: number | null;
    /** This Libya month's collected − expenses; null without reports.view_profit_loss. */
    cash_profit_month: number | null;
}

/** Even rows: six stats as 3 + 3 rather than 4 + 2. */
const statColumns: Record<number, string> = {
    1: 'sm:grid-cols-1',
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-3',
    4: 'sm:grid-cols-2 xl:grid-cols-4',
    5: 'sm:grid-cols-3',
    6: 'sm:grid-cols-3',
};

export default function Dashboard({ customers, products, invoices, expenses_month, cash_profit_month }: Props) {
    const { auth, tenant, permissions } = usePage().props;
    const { t } = useLocale();
    const money = (dirhams: number) => <Money value={dirhams} currencyClassName="text-base font-semibold" />;
    const stats = [customers, products, invoices, invoices, expenses_month, cash_profit_month].filter(
        (value) => value !== null,
    ).length;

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

            <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${statColumns[stats] ?? statColumns[4]}`}>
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
                            icon={Hourglass}
                            tone="warning"
                            label={t('dashboard.outstanding')}
                            href="/invoices?status=final"
                        >
                            {money(invoices.outstanding)}
                        </Stat>
                    </>
                )}
                {expenses_month !== null && (
                    <Stat icon={Wallet} tone="danger" label={t('dashboard.expenses_month')} href="/expenses">
                        {money(expenses_month)}
                    </Stat>
                )}
                {cash_profit_month !== null && (
                    <Stat
                        icon={ChartPie}
                        tone={cash_profit_month < 0 ? 'danger' : 'brand'}
                        label={t('dashboard.cash_profit_month')}
                        href="/reports/profit-loss"
                    >
                        {money(cash_profit_month)}
                    </Stat>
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
                                        ...(expenses_month === null
                                            ? []
                                            : [['dashboard.expenses', 'bg-danger', expenses_month] as const]),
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
                            <EmptyState
                                icon={ReceiptText}
                                action={
                                    permissions.includes('invoices.create_edit') && (
                                        <LinkButton href="/invoices/create" icon={Plus}>
                                            {t('invoices.new')}
                                        </LinkButton>
                                    )
                                }
                            >
                                {t('dashboard.no_invoices')}
                            </EmptyState>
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

/** Bars for each month's invoiced total, scaled to the busiest month. */
function MonthlyChart({ months }: { months: Monthly[] }) {
    const { t, locale } = useLocale();
    const peak = Math.max(...months.map((month) => month.total), 0);
    const width = 100 / Math.max(months.length, 1);
    const name = (month: string) => formatMonth(month, locale, 'short');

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
