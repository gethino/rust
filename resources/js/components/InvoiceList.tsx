import { Link } from '@inertiajs/react';
import { Ban, CircleCheck, Clock, FilePenLine, List, SquareKanban } from 'lucide-react';

import { ItemCard, type ListLayout, ListView, type Order, Row, SortTh, td, th } from '@/components/ListView';
import { InvoiceQuickLook } from '@/components/InvoiceQuickLook';
import { Badge, Ltr, Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { InvoiceRow, InvoiceStatus } from '@/types';

export const invoiceStatuses: InvoiceStatus[] = ['proforma', 'final', 'paid', 'cancelled'];

const tones = { proforma: 'info', final: 'warning', paid: 'success', cancelled: 'gray' } as const;
const statusIcons = { proforma: FilePenLine, final: Clock, paid: CircleCheck, cancelled: Ban } as const;

export function StatusBadge({ status }: { status: InvoiceStatus }) {
    const { t } = useLocale();

    return (
        <Badge tone={tones[status]} icon={statusIcons[status]}>
            {t(`invoices.status.${status}`)}
        </Badge>
    );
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
/** The balance only when some of the invoice has been paid; an untouched invoice owes its whole total, shown once. */
function partialBalance(invoice: InvoiceRow): number | null {
    const due = balance(invoice);

    return due !== null && due !== invoice.total_amount ? due : null;
}

function balance(invoice: InvoiceRow) {
    return invoice.status === 'final' ? invoice.total_amount - invoice.amount_paid : null;
}

export function InvoiceList({
    invoices,
    layout,
    showStatus,
    showCustomer = true,
    order,
}: {
    invoices: InvoiceRow[];
    layout: ListLayout;
    /** Off when a status tab already filters the list. */
    showStatus: boolean;
    showCustomer?: boolean;
    /** Makes the headings sort the list; leave out where the list isn't sortable. */
    order?: Order;
}) {
    const { t } = useLocale();
    const heading = (field: string, label: string, className = '') =>
        order ? (
            <SortTh field={field} order={order} className={className}>
                {label}
            </SortTh>
        ) : (
            <th className={`${th} ${className}`}>{label}</th>
        );

    return (
        <ListView
            layout={layout}
            table={
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            {heading('number', t('invoices.number'), 'w-px')}
                            {showCustomer && heading('customer', t('invoices.customer'))}
                            {heading('date', t('invoices.issue_date'), 'w-px')}
                            {showStatus && <th className={`${th} w-px`}>{t('invoices.status')}</th>}
                            {heading('total', t('invoices.total'), 'w-px text-end')}
                            <th className={`${th} w-px`}>
                                <span className="sr-only">{t('invoices.quick_look')}</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoices.map((invoice) => {
                            const due = partialBalance(invoice);

                            return (
                                <Row key={invoice.id} href={`/invoices/${invoice.id}`}>
                                    <td className={`${td} w-px whitespace-nowrap`}>
                                        <InvoiceNumber invoice={invoice} />
                                    </td>
                                    {showCustomer && <td className={`${td} font-medium`}>{invoice.customer_name}</td>}
                                    <td className={`${td} w-px whitespace-nowrap text-muted`}>
                                        <Ltr>{invoice.issue_date}</Ltr>
                                    </td>
                                    {showStatus && (
                                        <td className={`${td} w-px`}>
                                            <StatusBadge status={invoice.status} />
                                        </td>
                                    )}
                                    <td className={`${td} w-px text-end whitespace-nowrap`}>
                                        <p className="font-semibold">
                                            <Money value={invoice.total_amount} compact />
                                        </p>
                                        {due !== null && (
                                            <p className="text-xs font-semibold text-warning-text">
                                                {t('invoices.balance')}: <Money value={due} compact />
                                            </p>
                                        )}
                                    </td>
                                    <td className={`${td} w-px py-1`}>
                                        <InvoiceQuickLook invoice={invoice} />
                                    </td>
                                </Row>
                            );
                        })}
                    </tbody>
                </table>
            }
            cards={invoices.map((invoice) => {
                const due = partialBalance(invoice);

                return (
                    <ItemCard key={invoice.id} href={`/invoices/${invoice.id}`}>
                        <div className="flex items-start justify-between gap-3">
                            <div className="grid min-w-0 gap-0.5">
                                <p className="truncate font-semibold">
                                    {showCustomer ? invoice.customer_name : invoice.number}
                                </p>
                                <p className="text-xs text-muted">
                                    {showCustomer && (
                                        <>
                                            <Link
                                                href={`/invoices/${invoice.id}`}
                                                data-tour="invoice-link"
                                                className="text-brand-text hover:underline"
                                            >
                                                <Ltr>{invoice.number}</Ltr>
                                            </Link>
                                            {' · '}
                                        </>
                                    )}
                                    <Ltr>{invoice.issue_date}</Ltr>
                                </p>
                            </div>
                            <div className="grid shrink-0 justify-items-end gap-1">
                                <p className={`font-bold ${due === null ? '' : 'text-warning-text'}`}>
                                    <Ltr>{formatMoney(due ?? invoice.total_amount, true)}</Ltr>{' '}
                                    <span className="text-xs font-semibold text-muted">{t('app.currency')}</span>
                                </p>
                                {due !== null ? (
                                    <span className="text-xs text-warning-text">{t('invoices.balance')}</span>
                                ) : (
                                    showStatus && <StatusBadge status={invoice.status} />
                                )}
                            </div>
                            <div className="-my-2 -me-2">
                                <InvoiceQuickLook invoice={invoice} />
                            </div>
                        </div>
                    </ItemCard>
                );
            })}
        />
    );
}

export function InvoiceNumber({ invoice }: { invoice: InvoiceRow }) {
    return (
        <Link
            href={`/invoices/${invoice.id}`}
            data-tour="invoice-link"
            className="inline-flex min-h-11 items-center font-semibold text-brand-text hover:underline"
        >
            <Ltr>{invoice.number}</Ltr>
        </Link>
    );
}

/** Switch between the invoice list and the board; only offered where the board module is on. */
export function ViewSwitch({ active }: { active: 'list' | 'board' }) {
    const { t } = useLocale();

    const options = [
        { value: 'list', href: '/invoices', label: t('invoices.view_list'), icon: List },
        { value: 'board', href: '/invoices/board', label: t('invoices.view_board'), icon: SquareKanban },
    ] as const;

    return (
        <nav
            data-tour="board.switch"
            className="inline-flex rounded-[10px] border border-line bg-canvas p-0.5 dark:bg-white/5"
        >
            {options.map(({ value, href, label, icon: Icon }) => (
                <Link
                    key={value}
                    href={href}
                    aria-current={active === value ? 'page' : undefined}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors ${active === value ? 'bg-surface text-brand-text shadow-sm dark:bg-white/10' : 'text-muted hover:text-ink'}`}
                >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {label}
                </Link>
            ))}
        </nav>
    );
}
