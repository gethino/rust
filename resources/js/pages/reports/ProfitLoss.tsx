import { CalendarDays, Coins, Landmark, type LucideIcon, Tags } from 'lucide-react';

import { ItemCard, ItemFigures, ListView, td, th } from '@/components/ListView';
import { PeriodPicker, ReportPdfButton } from '@/components/PeriodPicker';
import { Card, EmptyState, Ltr, Money } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { formatMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Period } from '@/types';

interface Month {
    /** `YYYY-MM` */
    month: string;
    invoiced: number;
    collected: number;
    expenses: number;
    cash_profit: number;
    accrual_profit: number;
}

interface Props {
    period: Period;
    invoiced: number;
    collected: number;
    expenses: number;
    /** collected − expenses */
    cash_profit: number;
    /** invoiced − expenses */
    accrual_profit: number;
    /** Expenses per category, total desc; a null category (uncategorized) comes last. */
    categories: { category: string | null; total: number }[];
    /** Year periods only: 12 rows, January first. */
    months: Month[] | null;
}

export default function ProfitLoss({
    period,
    invoiced,
    collected,
    expenses,
    cash_profit,
    accrual_profit,
    categories,
    months,
}: Props) {
    const { t, locale } = useLocale();
    const columns: [string, (row: Month) => number][] = [
        [t('reports.invoiced'), (row) => row.invoiced],
        [t('reports.collected'), (row) => row.collected],
        [t('reports.expenses'), (row) => row.expenses],
        [t('reports.cash_profit'), (row) => row.cash_profit],
        [t('reports.accrual_profit'), (row) => row.accrual_profit],
    ];
    const signed = (value: number) => (
        <span className={value < 0 ? 'text-danger-text' : ''}>
            <Ltr>{formatMoney(value)}</Ltr>
        </span>
    );

    return (
        <AppLayout
            title={t('reports.profit-loss')}
            subtitle={t('reports.profit-loss.hint')}
            parent={{ label: t('reports.title'), href: '/reports' }}
            actions={<ReportPdfButton kind="profit-loss" period={period} />}
        >
            <PeriodPicker path="/reports/profit-loss" period={period} />

            <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
                <Statement
                    title={t('reports.cash_basis')}
                    hint={t('reports.cash_basis_hint')}
                    icon={Coins}
                    income={[t('reports.collected'), collected]}
                    expenses={expenses}
                    profit={cash_profit}
                />
                <Statement
                    title={t('reports.accrual_basis')}
                    hint={t('reports.accrual_basis_hint')}
                    icon={Landmark}
                    income={[t('reports.invoiced'), invoiced]}
                    expenses={expenses}
                    profit={accrual_profit}
                />
            </div>

            <Card title={t('reports.expense_categories')} icon={Tags}>
                {categories.length === 0 ? (
                    <EmptyState icon={Tags}>{t('reports.no_data')}</EmptyState>
                ) : (
                    <ul className="grid gap-3">
                        {categories.map(({ category, total }) => (
                            <li key={category ?? ''} className="grid gap-1.5">
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span className={`min-w-0 break-words ${category ? 'font-medium' : 'text-muted'}`}>
                                        {category ?? t('expenses.uncategorized')}
                                    </span>
                                    <span className="font-semibold whitespace-nowrap">
                                        <Money value={total} />
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-canvas dark:bg-white/5">
                                    <div
                                        className="h-full rounded-full bg-danger"
                                        style={{ width: `${expenses > 0 ? (total / expenses) * 100 : 0}%` }}
                                    />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            {months && (
                <Card title={t('reports.by_month')} icon={CalendarDays} flush>
                    <ListView
                        layout="table"
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('reports.month')}</th>
                                        {columns.map(([label]) => (
                                            <th key={label} className={`${th} text-end`}>
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {months.map((row) => (
                                        <tr key={row.month} className="hover:bg-canvas/60 dark:hover:bg-white/[0.03]">
                                            <td className={`${td} font-medium`}>
                                                {formatMonth(row.month, locale, 'long')}
                                            </td>
                                            {columns.map(([label, value]) => (
                                                <td key={label} className={`${td} text-end whitespace-nowrap`}>
                                                    {signed(value(row))}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={months.map((row) => (
                            <ItemCard key={row.month}>
                                <p className="font-semibold">{formatMonth(row.month, locale, 'long')}</p>
                                <ItemFigures items={columns.map(([label, value]) => [label, signed(value(row))])} />
                            </ItemCard>
                        ))}
                    />
                </Card>
            )}
        </AppLayout>
    );
}

/** Income − expenses = profit, as a small statement. */
function Statement({
    title,
    hint,
    icon,
    income: [incomeLabel, income],
    expenses,
    profit,
}: {
    title: string;
    hint: string;
    icon: LucideIcon;
    income: [label: string, amount: number];
    expenses: number;
    profit: number;
}) {
    const { t } = useLocale();
    const row = 'flex min-h-11 items-center justify-between gap-3 border-b border-line text-sm';

    return (
        <Card title={title} icon={icon}>
            <p className="-mt-2 mb-3 text-sm text-muted">{hint}</p>
            <dl>
                <div className={row}>
                    <dt>{incomeLabel}</dt>
                    <dd className="font-semibold whitespace-nowrap">
                        <Money value={income} />
                    </dd>
                </div>
                <div className={row}>
                    <dt>{t('reports.expenses')}</dt>
                    <dd className="font-semibold whitespace-nowrap text-danger-text">
                        <Money value={-expenses} />
                    </dd>
                </div>
                <div className="flex min-h-14 items-center justify-between gap-3">
                    <dt className="font-semibold">{t('reports.profit')}</dt>
                    <dd
                        className={`text-xl font-bold whitespace-nowrap sm:text-2xl ${profit < 0 ? 'text-danger-text' : 'text-brand-text'}`}
                    >
                        <Money value={profit} currencyClassName="text-sm font-semibold" />
                    </dd>
                </div>
            </dl>
        </Card>
    );
}
