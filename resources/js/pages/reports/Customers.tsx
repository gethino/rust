import { Link, usePage } from '@inertiajs/react';
import { Users } from 'lucide-react';
import type { ReactNode } from 'react';

import { ItemCard, ItemFigures, ListView, Row, td, th } from '@/components/ListView';
import { PeriodPicker, ReportPdfButton } from '@/components/PeriodPicker';
import { Card, EmptyState, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Period } from '@/types';

interface CustomerSalesRow {
    customer_id: number;
    /** The customer's current name and company (archived customers included). */
    name: string;
    company_name: string | null;
    invoice_count: number;
    invoiced: number;
    collected: number;
    /** All-time outstanding on final invoices, not limited to the period. */
    balance: number;
}

type Figures = Pick<CustomerSalesRow, 'invoice_count' | 'invoiced' | 'collected' | 'balance'>;

interface Props {
    period: Period;
    /** Customers with something invoiced or collected in the period, invoiced desc then name. */
    rows: CustomerSalesRow[];
    totals: Figures;
}

export default function Customers({ period, rows, totals }: Props) {
    const { permissions } = usePage().props;
    const { t } = useLocale();
    const canOpen = permissions.includes('customers.view');
    const columns: [string, (row: Figures) => string][] = [
        [t('reports.invoices'), (row) => String(row.invoice_count)],
        [t('reports.invoiced'), (row) => formatMoney(row.invoiced)],
        [t('reports.collected'), (row) => formatMoney(row.collected)],
        [t('reports.balance'), (row) => formatMoney(row.balance)],
    ];
    const figures = (row: Figures) =>
        columns.map(([label, value]): [string, ReactNode] => [label, <Ltr key={label}>{value(row)}</Ltr>]);

    return (
        <AppLayout
            title={t('reports.customers')}
            subtitle={t('reports.customers.hint')}
            parent={{ label: t('reports.title'), href: '/reports' }}
            actions={<ReportPdfButton kind="customers" period={period} />}
        >
            <PeriodPicker path="/reports/customers" period={period} />

            <Card flush>
                {rows.length === 0 ? (
                    <EmptyState icon={Users}>{t('reports.no_data')}</EmptyState>
                ) : (
                    <ListView
                        layout="table"
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('reports.customer')}</th>
                                        {columns.map(([label]) => (
                                            <th key={label} className={`${th} text-end`}>
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => (
                                        <Row
                                            key={row.customer_id}
                                            href={canOpen ? `/customers/${row.customer_id}` : null}
                                        >
                                            <td className={td}>
                                                <Customer row={row} canOpen={canOpen} />
                                            </td>
                                            {columns.map(([label, value]) => (
                                                <td key={label} className={`${td} text-end whitespace-nowrap`}>
                                                    <Ltr>{value(row)}</Ltr>
                                                </td>
                                            ))}
                                        </Row>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-canvas font-semibold dark:bg-white/5">
                                        <td className={td}>{t('reports.total')}</td>
                                        {columns.map(([label, value]) => (
                                            <td key={label} className={`${td} text-end whitespace-nowrap`}>
                                                <Ltr>{value(totals)}</Ltr>
                                            </td>
                                        ))}
                                    </tr>
                                </tfoot>
                            </table>
                        }
                        cards={[
                            ...rows.map((row) => (
                                <ItemCard key={row.customer_id} href={canOpen ? `/customers/${row.customer_id}` : null}>
                                    <Customer row={row} canOpen={canOpen} />
                                    <ItemFigures items={figures(row)} />
                                </ItemCard>
                            )),
                            <ItemCard key="totals">
                                <p className="font-semibold">{t('reports.total')}</p>
                                <ItemFigures items={figures(totals)} />
                            </ItemCard>,
                        ]}
                    />
                )}
                <p className="border-t border-line px-4 py-3 text-xs text-muted">{t('reports.balance_hint')}</p>
            </Card>
        </AppLayout>
    );
}

function Customer({ row, canOpen }: { row: CustomerSalesRow; canOpen: boolean }) {
    return (
        <div className="min-w-0">
            {canOpen ? (
                <Link
                    href={`/customers/${row.customer_id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-brand-text hover:underline"
                >
                    {row.name}
                </Link>
            ) : (
                <p className="font-semibold">{row.name}</p>
            )}
            {row.company_name && <p className="truncate text-xs text-muted">{row.company_name}</p>}
        </div>
    );
}
