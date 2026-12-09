import { Link, usePage } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, BookOpen, Scale, TriangleAlert } from 'lucide-react';

import { ItemCard, ItemFigures, ListView, Row, td, th } from '@/components/ListView';
import { PeriodPicker, ReportPdfButton } from '@/components/PeriodPicker';
import { Badge, Card, EmptyState, Ltr, Money, Stat } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { PaymentMethod, Period, Permission } from '@/types';

type LedgerEntry = {
    date: string;
    /** Always positive; `kind` gives the direction. */
    amount: number;
    /** Running balance from 0 at period start, after this entry. */
    balance: number;
} & (
    | {
          kind: 'in';
          payment_id: number;
          invoice_id: number;
          invoice_number: string;
          customer_name: string;
          method: PaymentMethod;
      }
    | { kind: 'out'; expense_id: number; title: string; category: string | null }
);

interface Props {
    period: Period;
    /** Chronological: date, then payments before expenses, then id. */
    entries: LedgerEntry[];
    /** Over the whole period, even when entries are cut off. */
    totals: { in: number; out: number; net: number };
    /** True when only the first 2000 entries are listed. */
    truncated: boolean;
}

export default function Ledger({ period, entries, totals, truncated }: Props) {
    const { t } = useLocale();
    const { permissions } = usePage().props;
    const money = (value: number) => <Money value={value} compact currencyClassName="text-base font-semibold" />;
    const amount = (value: number | null) => (value === null ? '—' : <Ltr>{formatMoney(value)}</Ltr>);

    return (
        <AppLayout
            title={t('reports.ledger')}
            subtitle={t('reports.ledger.hint')}
            parent={{ label: t('reports.title'), href: '/reports' }}
            actions={<ReportPdfButton kind="ledger" period={period} />}
        >
            <PeriodPicker path="/reports/ledger" period={period} />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                <Stat
                    icon={ArrowDownLeft}
                    tone="brand"
                    label={t('reports.money_in')}
                    hint={t('reports.collected_hint')}
                >
                    {money(totals.in)}
                </Stat>
                <Stat
                    icon={ArrowUpRight}
                    tone="danger"
                    label={t('reports.money_out')}
                    hint={t('reports.expenses_hint')}
                >
                    {money(totals.out)}
                </Stat>
                <Stat
                    icon={Scale}
                    tone={totals.net < 0 ? 'danger' : 'info'}
                    label={t('reports.net')}
                    className="col-span-2 sm:col-span-1"
                    hint={t('reports.net_hint')}
                >
                    {money(totals.net)}
                </Stat>
            </div>

            {truncated && (
                <p
                    role="status"
                    className="flex items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning-text"
                >
                    <TriangleAlert aria-hidden className="size-5 shrink-0" />
                    {t('reports.truncated')}
                </p>
            )}

            <Card flush>
                {entries.length === 0 ? (
                    <EmptyState icon={BookOpen}>{t('reports.no_data')}</EmptyState>
                ) : (
                    <ListView
                        layout="table"
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('reports.date')}</th>
                                        <th className={th}>{t('reports.entry')}</th>
                                        <th className={`${th} text-end`}>{t('reports.money_in')}</th>
                                        <th className={`${th} text-end`}>{t('reports.money_out')}</th>
                                        <th className={`${th} text-end`}>{t('reports.running_balance')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {entries.map((entry) => (
                                        <Row key={key(entry)} href={entryHref(entry, permissions)}>
                                            <td className={`${td} whitespace-nowrap text-muted`}>
                                                <Ltr>{entry.date}</Ltr>
                                            </td>
                                            <td className={td}>
                                                <Entry entry={entry} />
                                            </td>
                                            <td
                                                className={`${td} text-end font-semibold whitespace-nowrap text-brand-text`}
                                            >
                                                {entry.kind === 'in' && amount(entry.amount)}
                                            </td>
                                            <td
                                                className={`${td} text-end font-semibold whitespace-nowrap text-danger-text`}
                                            >
                                                {entry.kind === 'out' && amount(entry.amount)}
                                            </td>
                                            <td className={`${td} text-end whitespace-nowrap`}>
                                                {amount(entry.balance)}
                                            </td>
                                        </Row>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={entries.map((entry) => (
                            <ItemCard key={key(entry)} href={entryHref(entry, permissions)}>
                                <div className="flex items-start justify-between gap-3">
                                    <Entry entry={entry} />
                                    <span className="text-sm whitespace-nowrap text-muted">
                                        <Ltr>{entry.date}</Ltr>
                                    </span>
                                </div>
                                <ItemFigures
                                    items={[
                                        [
                                            entry.kind === 'in' ? t('reports.money_in') : t('reports.money_out'),
                                            <span
                                                key="amount"
                                                className={entry.kind === 'in' ? 'text-brand-text' : 'text-danger-text'}
                                            >
                                                {amount(entry.amount)}
                                            </span>,
                                        ],
                                        [t('reports.running_balance'), amount(entry.balance)],
                                    ]}
                                />
                            </ItemCard>
                        ))}
                    />
                )}
            </Card>
        </AppLayout>
    );
}

function key(entry: LedgerEntry) {
    return entry.kind === 'in' ? `in-${entry.payment_id}` : `out-${entry.expense_id}`;
}

/** Where a ledger line leads: a payment to its invoice, an expense to its list entry, when the member may open it. */
function entryHref(entry: LedgerEntry, permissions: Permission[]): string | null {
    if (entry.kind === 'in') {
        return permissions.includes('invoices.view') ? `/invoices/${entry.invoice_id}` : null;
    }

    return permissions.includes('expenses.view') ? `/expenses?month=all&q=${encodeURIComponent(entry.title)}` : null;
}

function Entry({ entry }: { entry: LedgerEntry }) {
    const { permissions } = usePage().props;
    const { t } = useLocale();

    if (entry.kind === 'out') {
        return (
            <div className="min-w-0">
                <p className="font-semibold break-words">{entry.title}</p>
                <p className="mt-0.5">
                    <Badge>{entry.category ?? t('expenses.uncategorized')}</Badge>
                </p>
            </div>
        );
    }

    const label = (
        <>
            {t('reports.payment')} <Ltr>{entry.invoice_number}</Ltr>
        </>
    );

    return (
        <div className="min-w-0">
            <p className="font-semibold">
                {permissions.includes('invoices.view') ? (
                    <Link
                        href={`/invoices/${entry.invoice_id}`}
                        className="inline-flex min-h-11 items-center gap-1 text-brand-text hover:underline"
                    >
                        {label}
                    </Link>
                ) : (
                    label
                )}
            </p>
            <p className="text-xs text-muted">
                {entry.customer_name} · {t(`payments.method.${entry.method}`)}
            </p>
        </div>
    );
}
