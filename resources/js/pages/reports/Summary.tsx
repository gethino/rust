import { Banknote, CalendarDays, FileText, ReceiptText, Wallet } from 'lucide-react';

import { ItemCard, ItemFigures, ListView, td, th } from '@/components/ListView';
import { PeriodPicker, ReportPdfButton } from '@/components/PeriodPicker';
import { Card, Ltr, Money, Stat } from '@/components/ui';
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
    expenses: number | null;
}

interface Props {
    period: Period;
    invoiced: number;
    collected: number;
    /** Final or paid invoices issued in the period. */
    invoice_count: number;
    /** Null without reports.view_profit_loss. */
    expenses: number | null;
    /** Year periods only: 12 rows, January first. */
    months: Month[] | null;
}

export default function Summary({ period, invoiced, collected, invoice_count, expenses, months }: Props) {
    const { t, locale } = useLocale();
    const money = (value: number) => <Money value={value} compact currencyClassName="text-base font-semibold" />;
    const amount = (value: number | null) => (value === null ? '—' : <Ltr>{formatMoney(value)}</Ltr>);
    const columns: [string, (row: Month) => number | null][] = [
        [t('reports.invoiced'), (row) => row.invoiced],
        [t('reports.collected'), (row) => row.collected],
    ];
    if (expenses !== null) {
        columns.push([t('reports.expenses'), (row) => row.expenses]);
    }

    return (
        <AppLayout
            title={t('reports.summary')}
            subtitle={t('reports.summary.hint')}
            parent={{ label: t('reports.title'), href: '/reports' }}
            actions={<ReportPdfButton kind="summary" period={period} />}
        >
            <PeriodPicker path="/reports/summary" period={period} />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] sm:gap-4">
                <Stat icon={ReceiptText} tone="brand" label={t('reports.invoiced')} hint={t('reports.invoiced_hint')}>
                    {money(invoiced)}
                </Stat>
                <Stat icon={Banknote} tone="info" label={t('reports.collected')} hint={t('reports.collected_hint')}>
                    {money(collected)}
                </Stat>
                <Stat
                    icon={FileText}
                    tone="warning"
                    label={t('reports.invoice_count')}
                    hint={t('reports.invoice_count_hint')}
                >
                    <Ltr>{invoice_count}</Ltr>
                </Stat>
                {expenses !== null && (
                    <Stat icon={Wallet} tone="danger" label={t('reports.expenses')} hint={t('reports.expenses_hint')}>
                        {money(expenses)}
                    </Stat>
                )}
            </div>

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
                                                    {amount(value(row))}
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
                                <ItemFigures items={columns.map(([label, value]) => [label, amount(value(row))])} />
                            </ItemCard>
                        ))}
                    />
                </Card>
            )}
        </AppLayout>
    );
}
