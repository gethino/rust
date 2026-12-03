import { CircleCheck, type LucideIcon, Mail, MapPin, Pencil, Plus, ReceiptText, UserRound, Wallet } from 'lucide-react';

import { InvoiceList, statusTabs } from '@/components/InvoiceList';
import { LayoutSwitch, useListLayout } from '@/components/ListView';
import { Tabs } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Badge, Card, EmptyState, LinkButton, Ltr, WhatsApp } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Customer, InvoiceRow, InvoiceStatus, Paginator } from '@/types';

interface Props {
    customer: Customer;
    /** Null when the member may not view invoices. */
    invoices: Paginator<InvoiceRow> | null;
    filters: { status: 'all' | InvoiceStatus };
    totals: { invoiced: number; paid: number; balance: number } | null;
    can_manage: boolean;
    can_create_invoice: boolean;
}

export default function CustomerShow({ customer, invoices, filters, totals, can_manage, can_create_invoice }: Props) {
    const { t } = useLocale();
    const [layout, setLayout] = useListLayout();

    return (
        <AppLayout
            title={customer.name}
            subtitle={
                customer.kind === 'person_in_company'
                    ? (customer.company_name ?? undefined)
                    : t(`customers.kind.${customer.kind}`)
            }
            parent={{ label: t('customers.title'), href: '/customers' }}
            actions={
                <>
                    {can_manage && (
                        <LinkButton href={`/customers/${customer.id}/edit`} variant="secondary" icon={Pencil}>
                            {t('app.edit')}
                        </LinkButton>
                    )}
                    {can_create_invoice && !customer.archived_at && (
                        <LinkButton href={`/invoices/create?customer_id=${customer.id}`} icon={Plus}>
                            {t('invoices.new')}
                        </LinkButton>
                    )}
                </>
            }
        >
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                <Card
                    title={t('customers.contact')}
                    icon={UserRound}
                    actions={customer.archived_at && <Badge>{t('customers.archived_badge')}</Badge>}
                >
                    <ul className="grid gap-1 text-sm">
                        <li>
                            <WhatsApp phone={customer.phone} />
                        </li>
                        {customer.email && (
                            <li className="flex min-h-11 items-center gap-2">
                                <Mail aria-hidden className="size-4 shrink-0 text-muted" />
                                <a href={`mailto:${customer.email}`} className="hover:underline">
                                    <Ltr>{customer.email}</Ltr>
                                </a>
                            </li>
                        )}
                        {customer.address && (
                            <li className="flex items-start gap-2 py-2">
                                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
                                <span className="whitespace-pre-line">{customer.address}</span>
                            </li>
                        )}
                    </ul>
                </Card>

                {totals && (
                    <div className="grid gap-3 sm:grid-cols-3 sm:gap-4 lg:col-span-2">
                        <Stat
                            icon={ReceiptText}
                            tone="bg-info-soft text-info-text"
                            label={t('customers.invoiced')}
                            amount={totals.invoiced}
                        />
                        <Stat
                            icon={CircleCheck}
                            tone="bg-brand-soft text-brand-text"
                            label={t('customers.paid')}
                            amount={totals.paid}
                        />
                        <Stat
                            icon={Wallet}
                            tone="bg-warning-soft text-warning-text"
                            label={t('customers.balance')}
                            amount={totals.balance}
                        />
                    </div>
                )}
            </div>

            {invoices && (
                <Card title={t('customers.invoices')} icon={ReceiptText} flush>
                    <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
                        <Tabs
                            tabs={statusTabs(`/customers/${customer.id}`, filters.status).map((tab) => ({
                                ...tab,
                                label: tab.status === 'all' ? t('invoices.all') : t(`invoices.status.${tab.status}`),
                            }))}
                        />
                        <LayoutSwitch layout={layout} onChange={setLayout} />
                    </div>

                    {invoices.data.length === 0 ? (
                        <EmptyState icon={ReceiptText}>{t('app.empty')}</EmptyState>
                    ) : (
                        <InvoiceList
                            invoices={invoices.data}
                            layout={layout}
                            showStatus={filters.status === 'all'}
                            showCustomer={false}
                        />
                    )}

                    <Pagination page={invoices} />
                </Card>
            )}
        </AppLayout>
    );
}

function Stat({ icon: Icon, tone, label, amount }: { icon: LucideIcon; tone: string; label: string; amount: number }) {
    const { t } = useLocale();

    return (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 sm:block sm:p-5">
            <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                <Icon aria-hidden className="size-5" />
            </span>
            <div className="sm:mt-3">
                <p className="text-xl font-bold">
                    <Ltr>{formatMoney(amount)}</Ltr> <span className="text-sm font-semibold">{t('app.currency')}</span>
                </p>
                <p className="text-sm text-muted">{label}</p>
            </div>
        </div>
    );
}
