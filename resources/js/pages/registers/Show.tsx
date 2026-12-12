import { Link } from '@inertiajs/react';
import { Landmark, Lock } from 'lucide-react';

import { Difference } from '@/components/RegisterFigures';
import { td, th } from '@/components/ListView';
import { Badge, Card, EmptyState, LinkButton, Ltr, Money } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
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

export default function ShowRegister({ register, closed_by, totals, expected_cash, note, sales, can_close }: Props) {
    const { t } = useLocale();
    const isOpen = register.closed_at === null;

    return (
        <AppLayout
            title={`${t('registers.title')} #${register.id}`}
            subtitle={register.cashier ?? undefined}
            actions={
                can_close && (
                    <LinkButton href={`/registers/${register.id}/closure`} icon={Lock}>
                        {t('registers.close_button')}
                    </LinkButton>
                )
            }
        >
            <Card
                title={t('registers.title')}
                icon={Landmark}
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
                    {t('registers.opened')}: <Ltr>{register.opened_at.slice(0, 16).replace('T', ' ')}</Ltr>
                    {register.closed_at && (
                        <>
                            {' · '}
                            {t('registers.closed')}: <Ltr>{register.closed_at.slice(0, 16).replace('T', ' ')}</Ltr>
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

            <Card flush title={t('registers.sales')}>
                {sales.length === 0 ? (
                    <EmptyState icon={Landmark}>{t('registers.no_sales')}</EmptyState>
                ) : (
                    <div className="overflow-x-auto">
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
