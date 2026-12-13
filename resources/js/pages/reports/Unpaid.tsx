import { Link, usePage } from '@inertiajs/react';
import { CircleCheck, Clock, FileDown, OctagonAlert, TriangleAlert } from 'lucide-react';

import { ItemCard, ItemFigures, ListView, Row, td, th } from '@/components/ListView';
import { AnchorButton, Badge, Card, EmptyState, Ltr, Money, Stat } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

type Age = 'not_due' | 'days1_to30' | 'days31_to60' | 'over60';

interface UnpaidRow {
    invoice_id: number;
    number: string;
    customer_id: number;
    customer: string;
    issue_date: string;
    due_date: string;
    total: number;
    paid: number;
    balance: number;
    days_overdue: number;
    age: Age;
}

interface Props {
    as_of: string;
    /** Oldest due date first. */
    rows: UnpaidRow[];
    ages: { age: Age; count: number; balance: number }[];
    balance: number;
}

const tones = { not_due: 'brand', days1_to30: 'info', days31_to60: 'warning', over60: 'danger' } as const;
const icons = { not_due: CircleCheck, days1_to30: Clock, days31_to60: TriangleAlert, over60: OctagonAlert } as const;
const badgeTones = { not_due: 'success', days1_to30: 'info', days31_to60: 'warning', over60: 'danger' } as const;

export default function Unpaid({ as_of, rows, ages, balance }: Props) {
    const { permissions } = usePage().props;
    const { t } = useLocale();
    const canOpen = permissions.includes('invoices.view');
    const overdue = (row: UnpaidRow) =>
        row.days_overdue > 0 ? (
            <Badge tone={badgeTones[row.age]}>{t('reports.days_late', { count: row.days_overdue })}</Badge>
        ) : (
            <Badge tone="success">{t('reports.not_due')}</Badge>
        );

    return (
        <AppLayout
            title={t('reports.unpaid')}
            subtitle={t('reports.unpaid.hint')}
            parent={{ label: t('reports.title'), href: '/reports' }}
            actions={
                <AnchorButton
                    href="/reports/unpaid/pdf"
                    target="_blank"
                    rel="noopener"
                    variant="secondary"
                    icon={FileDown}
                >
                    {t('pdf.open')}
                </AnchorButton>
            }
        >
            <p className="text-sm text-muted">
                {t('reports.as_of')}: <Ltr>{as_of}</Ltr>
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                {ages.map((total) => (
                    <Stat
                        key={total.age}
                        icon={icons[total.age]}
                        tone={tones[total.age]}
                        label={`${t(`reports.age.${total.age}`)} · ${total.count}`}
                    >
                        <Money value={total.balance} compact />
                    </Stat>
                ))}
            </div>

            <Card flush>
                {rows.length === 0 ? (
                    <EmptyState icon={CircleCheck}>{t('reports.unpaid_none')}</EmptyState>
                ) : (
                    <ListView
                        layout="table"
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('reports.invoice')}</th>
                                        <th className={th}>{t('reports.customer')}</th>
                                        <th className={th}>{t('reports.issued')}</th>
                                        <th className={th}>{t('reports.due')}</th>
                                        <th className={th}>{t('reports.overdue')}</th>
                                        <th className={`${th} text-end`}>{t('reports.total')}</th>
                                        <th className={`${th} text-end`}>{t('reports.paid')}</th>
                                        <th className={`${th} text-end`}>{t('reports.balance')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => (
                                        <Row key={row.invoice_id} href={canOpen ? `/invoices/${row.invoice_id}` : null}>
                                            <td className={td}>
                                                {canOpen ? (
                                                    <Link
                                                        href={`/invoices/${row.invoice_id}`}
                                                        className="inline-flex min-h-11 items-center font-semibold text-brand-text hover:underline"
                                                    >
                                                        <Ltr>{row.number}</Ltr>
                                                    </Link>
                                                ) : (
                                                    <Ltr>{row.number}</Ltr>
                                                )}
                                            </td>
                                            <td className={td}>{row.customer}</td>
                                            <td className={`${td} whitespace-nowrap`}>
                                                <Ltr>{row.issue_date}</Ltr>
                                            </td>
                                            <td className={`${td} whitespace-nowrap`}>
                                                <Ltr>{row.due_date}</Ltr>
                                            </td>
                                            <td className={td}>{overdue(row)}</td>
                                            <td className={`${td} text-end whitespace-nowrap`}>
                                                <Money value={row.total} compact />
                                            </td>
                                            <td className={`${td} text-end whitespace-nowrap`}>
                                                <Money value={row.paid} compact />
                                            </td>
                                            <td className={`${td} text-end font-semibold whitespace-nowrap`}>
                                                <Money value={row.balance} compact />
                                            </td>
                                        </Row>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-canvas font-semibold dark:bg-white/5">
                                        <td className={td} colSpan={7}>
                                            {t('reports.total')}
                                        </td>
                                        <td className={`${td} text-end whitespace-nowrap`}>
                                            <Money value={balance} compact />
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        }
                        cards={[
                            ...rows.map((row) => (
                                <ItemCard key={row.invoice_id} href={canOpen ? `/invoices/${row.invoice_id}` : null}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-semibold">
                                                <Ltr>{row.number}</Ltr>
                                            </p>
                                            <p className="truncate text-xs text-muted">{row.customer}</p>
                                        </div>
                                        {overdue(row)}
                                    </div>
                                    <ItemFigures
                                        items={[
                                            [t('reports.due'), <Ltr key="due">{row.due_date}</Ltr>],
                                            [t('reports.balance'), <Money key="balance" value={row.balance} compact />],
                                        ]}
                                    />
                                </ItemCard>
                            )),
                            <ItemCard key="total">
                                <p className="font-semibold">{t('reports.total')}</p>
                                <ItemFigures
                                    items={[[t('reports.balance'), <Money key="balance" value={balance} compact />]]}
                                />
                            </ItemCard>,
                        ]}
                    />
                )}
            </Card>
        </AppLayout>
    );
}
