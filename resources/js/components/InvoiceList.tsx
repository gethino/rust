import { Link } from '@inertiajs/react';

import { ItemCard, type ListLayout, ListView, Row, td, th } from '@/components/ListView';
import { Badge, Ltr } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { InvoiceRow, InvoiceStatus } from '@/types';

export const invoiceStatuses: InvoiceStatus[] = ['proforma', 'final', 'paid', 'cancelled'];

const tones = { proforma: 'info', final: 'warning', paid: 'success', cancelled: 'gray' } as const;

export function StatusBadge({ status }: { status: InvoiceStatus }) {
    const { t } = useLocale();

    return <Badge tone={tones[status]}>{t(`invoices.status.${status}`)}</Badge>;
}

/** Status tab links for a list filtered by `?status=`, keeping the other query parameters. */
export function statusTabs(path: string, current: string, keep: Record<string, string> = {}) {
    return (['all', ...invoiceStatuses] as const).map((status) => ({
        status,
        href: `${path}?${new URLSearchParams({ ...keep, status }).toString()}`,
        active: current === status,
    }));
}

/** The money a final invoice still awaits; nothing for the other statuses. */
function balance(invoice: InvoiceRow) {
    return invoice.status === 'final' ? invoice.total_amount - invoice.amount_paid : null;
}

export function InvoiceList({
    invoices,
    layout,
    showStatus,
    showCustomer = true,
}: {
    invoices: InvoiceRow[];
    layout: ListLayout;
    /** Off when a status tab already filters the list. */
    showStatus: boolean;
    showCustomer?: boolean;
}) {
    const { t } = useLocale();

    return (
        <ListView
            layout={layout}
            table={
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            <th className={th}>{t('invoices.number')}</th>
                            {showCustomer && <th className={th}>{t('invoices.customer')}</th>}
                            <th className={th}>{t('invoices.issue_date')}</th>
                            {showStatus && <th className={th}>{t('invoices.status')}</th>}
                            <th className={`${th} text-end`}>{t('invoices.total')}</th>
                            <th className={`${th} text-end`}>{t('invoices.balance')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoices.map((invoice) => {
                            const due = balance(invoice);

                            return (
                                <Row key={invoice.id} href={`/invoices/${invoice.id}`}>
                                    <td className={td}>
                                        <InvoiceNumber invoice={invoice} />
                                    </td>
                                    {showCustomer && <td className={td}>{invoice.customer_name}</td>}
                                    <td className={`${td} text-muted`}>
                                        <Ltr>{invoice.issue_date}</Ltr>
                                    </td>
                                    {showStatus && (
                                        <td className={td}>
                                            <StatusBadge status={invoice.status} />
                                        </td>
                                    )}
                                    <td className={`${td} text-end font-semibold`}>
                                        <Ltr>{formatMoney(invoice.total_amount)}</Ltr>
                                    </td>
                                    <td className={`${td} text-end`}>
                                        {due === null ? (
                                            <span className="text-muted">—</span>
                                        ) : (
                                            <span className="font-semibold text-warning-text">
                                                <Ltr>{formatMoney(due)}</Ltr>
                                            </span>
                                        )}
                                    </td>
                                </Row>
                            );
                        })}
                    </tbody>
                </table>
            }
            cards={invoices.map((invoice) => {
                const due = balance(invoice);

                return (
                    <ItemCard key={invoice.id} href={`/invoices/${invoice.id}`}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <InvoiceNumber invoice={invoice} />
                                {showCustomer && <p className="truncate font-semibold">{invoice.customer_name}</p>}
                            </div>
                            {showStatus && <StatusBadge status={invoice.status} />}
                        </div>
                        <dl className="grid grid-cols-2 gap-2 text-sm">
                            <div>
                                <dt className="text-xs text-muted">{t('invoices.issue_date')}</dt>
                                <dd>
                                    <Ltr>{invoice.issue_date}</Ltr>
                                </dd>
                            </div>
                            <div className="text-end">
                                <dt className="text-xs text-muted">
                                    {due === null ? t('invoices.total') : t('invoices.balance')}
                                </dt>
                                <dd className={`font-semibold ${due === null ? '' : 'text-warning-text'}`}>
                                    <Ltr>{formatMoney(due ?? invoice.total_amount)}</Ltr> {t('app.currency')}
                                </dd>
                            </div>
                        </dl>
                    </ItemCard>
                );
            })}
        />
    );
}

function InvoiceNumber({ invoice }: { invoice: InvoiceRow }) {
    return (
        <Link
            href={`/invoices/${invoice.id}`}
            className="inline-flex min-h-11 items-center font-semibold text-brand-text hover:underline"
        >
            <Ltr>{invoice.number}</Ltr>
        </Link>
    );
}
