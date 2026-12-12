import { Link } from '@inertiajs/react';
import { Landmark, Lock, Printer } from 'lucide-react';

import { Difference } from '@/components/RegisterFigures';
import { td, th } from '@/components/ListView';
import { AnchorButton, Badge, Card, EmptyState, LinkButton, Ltr, Money } from '@/components/ui';
import { Denomination } from '@/components/Denomination';
import { PosTabs } from '@/components/PosTabs';
import AppLayout from '@/layouts/AppLayout';
import { formatDateTime } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { PaymentMethod, RegisterRow, RegisterTotals } from '@/types';

interface Sale {
    payment_id: number;
    invoice_id: number;
    invoice_number: string;
    method: PaymentMethod;
    amount: number;
    paid_at: string;
    reversed: boolean;
}

interface Props {
    register: RegisterRow;
    closed_by: string | null;
    totals: RegisterTotals | null;
    expected_cash: number | null;
    count_breakdown: [number, number][] | null;
    note: string | null;
    sales: Sale[];
    can_close: boolean;
}

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-xl font-bold">{children}</dd>
        </div>
    );
}

export default function ShowRegister({
    register,
    closed_by,
    totals,
    expected_cash,
    count_breakdown,
    note,
    sales,
    can_close,
}: Props) {
    const { t, locale } = useLocale();
    const isOpen = register.closed_at === null;

    return (
        <AppLayout
            title={`${t('registers.one')} #${register.id}`}
            subtitle={register.cashier ?? undefined}
            actions={
                <>
                    <AnchorButton
                        href={`/registers/${register.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        variant="secondary"
                        icon={Printer}
                    >
                        {t('registers.print_report')}
                    </AnchorButton>
                    {can_close && (
                        <LinkButton href={`/registers/${register.id}/closure`} icon={Lock}>
                            {t('registers.close_button')}
                        </LinkButton>
                    )}
                </>
            }
        >
            <PosTabs />
            <Card
                actions={
                    <Badge tone={isOpen ? 'info' : 'gray'}>
                        {isOpen ? t('registers.status_open') : t('registers.status_closed')}
                    </Badge>
                }
            >
                <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <Figure label={t('registers.float')}>
                        <Money value={register.opening_float} compact />
                    </Figure>
                    <Figure label={t('registers.expected')}>
                        {expected_cash === null ? '—' : <Money value={expected_cash} compact />}
                    </Figure>
                    <Figure label={t('registers.counted')}>
                        {register.counted_cash === null ? '—' : <Money value={register.counted_cash} compact />}
                    </Figure>
                    <Figure label={t('registers.difference')}>
                        {register.difference === null ? '—' : <Difference value={register.difference} />}
                    </Figure>
                </dl>
                <p className="mt-4 text-sm text-muted">
                    {t('registers.opened')}: <Ltr>{formatDateTime(register.opened_at, locale)}</Ltr>
                    {register.closed_at && (
                        <>
                            {' · '}
                            {t('registers.closed')}: <Ltr>{formatDateTime(register.closed_at, locale)}</Ltr>
                            {closed_by && ` · ${t('registers.closed_by', { name: closed_by })}`}
                        </>
                    )}
                </p>
                {note && <p className="mt-2 rounded-xl bg-canvas px-4 py-3 text-sm">{note}</p>}
            </Card>

            {totals && totals.methods.length > 0 && (
                <Card title={t('registers.sales_by_method')}>
                    <ul className="grid gap-2 text-sm">
                        {totals.methods.map((total) => (
                            <li key={total.method} className="flex justify-between gap-3">
                                <span className="text-muted">
                                    {t(`payments.method.${total.method}`)} ·{' '}
                                    {t('registers.sales_count', { count: total.count })}
                                </span>
                                <span className="font-semibold">
                                    <Money value={total.amount} compact />
                                </span>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {count_breakdown && count_breakdown.some(([, count]) => count > 0) && (
                <Card title={t('registers.count_each')}>
                    <ul className="grid gap-2 text-sm">
                        {count_breakdown
                            .filter(([, count]) => count > 0)
                            .map(([denomination, count]) => (
                                <li key={denomination} className="flex items-center justify-between gap-3">
                                    <span className="flex items-center gap-3 font-medium">
                                        <Denomination value={denomination} />
                                        <Ltr>{formatMoney(denomination, true)}</Ltr>
                                    </span>
                                    <span className="text-muted">
                                        <Ltr>× {count}</Ltr>
                                    </span>
                                </li>
                            ))}
                    </ul>
                </Card>
            )}

            <Card flush title={t('registers.sales')}>
                {sales.length === 0 ? (
                    <EmptyState icon={Landmark}>{t('registers.no_sales')}</EmptyState>
                ) : (
                    <div className="overflow-x-clip">
                        <table className="w-full text-sm">
                            <thead>
                                <tr>
                                    <th className={th}>{t('registers.invoice')}</th>
                                    <th className={th}>{t('payments.method')}</th>
                                    <th className={`${th} text-end`}>{t('expenses.amount')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.map((sale) => (
                                    <tr
                                        key={sale.payment_id}
                                        className={sale.reversed ? 'text-muted line-through' : ''}
                                    >
                                        <td className={td}>
                                            <Link
                                                href={`/invoices/${sale.invoice_id}`}
                                                className="font-medium text-brand-text hover:underline"
                                            >
                                                <Ltr>{sale.invoice_number}</Ltr>
                                            </Link>
                                            {sale.reversed && (
                                                <span className="ms-2 no-underline">
                                                    <Badge tone="danger">{t('registers.reversed_sale')}</Badge>
                                                </span>
                                            )}
                                        </td>
                                        <td className={td}>{t(`payments.method.${sale.method}`)}</td>
                                        <td className={`${td} text-end font-semibold whitespace-nowrap`}>
                                            <Money value={sale.amount} compact />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </AppLayout>
    );
}
