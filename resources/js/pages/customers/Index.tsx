import { Link, router } from '@inertiajs/react';
import { Archive, ArchiveRestore, Mail, Pencil, Plus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CustomerDialog } from '@/components/CustomerDialog';

import {
    ItemCard,
    LayoutSwitch,
    ListView,
    Row,
    SortSelect,
    SortTh,
    td,
    th,
    useListLayout,
} from '@/components/ListView';
import { confirmAction } from '@/components/ConfirmDialog';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Button, Card, EmptyState, IconButton, Ltr, WhatsApp } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { isPlaceholderPhone } from '@/lib/phone';
import type { Customer, Paginator } from '@/types';

interface Props {
    customers: Paginator<Customer>;
    filters: { q: string; archived: boolean; sort: string | null; dir: 'asc' | 'desc' | null };
    companies: string[];
    can_manage: boolean;
}

export default function CustomersIndex({ customers, filters, companies, can_manage }: Props) {
    const { t } = useLocale();
    const [dialog, setDialog] = useState<Customer | 'new' | null>(null);
    const setAdding = (adding: boolean) => setDialog(adding ? 'new' : null);
    // The dashboard's "add a customer" prompt arrives as `?new`.
    useEffect(() => {
        if (can_manage && new URLSearchParams(window.location.search).has('new')) {
            setAdding(true);
        }
    }, [can_manage]);
    const [layout, setLayout] = useListLayout();
    const order = { sort: filters.sort ?? 'name', dir: filters.dir ?? 'asc' } as const;
    const search = filters.q ? `&q=${encodeURIComponent(filters.q)}` : '';

    return (
        <AppLayout
            title={t('customers.title')}
            subtitle={t('customers.subtitle')}
            actions={
                can_manage && (
                    <Button icon={Plus} onClick={() => setAdding(true)} data-tour="customer.add">
                        {t('customers.new')}
                    </Button>
                )
            }
        >
            <Card flush>
                <ListToolbar
                    action="/customers"
                    query={filters.q}
                    placeholder={t('customers.search')}
                    keep={{
                        ...(filters.archived ? { archived: 'true' } : {}),
                        ...(filters.sort ? { sort: order.sort, dir: order.dir } : {}),
                    }}
                    tabs={[
                        {
                            label: t('customers.active'),
                            href: `/customers?archived=false${search}`,
                            active: !filters.archived,
                        },
                        {
                            label: t('customers.archived'),
                            href: `/customers?archived=true${search}`,
                            active: filters.archived,
                        },
                    ]}
                >
                    <SortSelect
                        cards={layout === 'cards'}
                        order={order}
                        fields={[
                            { field: 'name', label: t('customers.name') },
                            { field: 'phone', label: t('customers.phone') },
                            { field: 'email', label: t('customers.email') },
                        ]}
                    />
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {customers.data.length === 0 ? (
                    <EmptyState
                        icon={Users}
                        action={
                            !filters.q &&
                            !filters.archived &&
                            can_manage && (
                                <Button icon={Plus} onClick={() => setAdding(true)}>
                                    {t('customers.new')}
                                </Button>
                            )
                        }
                    >
                        {filters.q || filters.archived ? t('app.no_results') : t('customers.empty')}
                    </EmptyState>
                ) : (
                    <ListView
                        layout={layout}
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <SortTh field="name" order={order}>
                                            {t('customers.name')}
                                        </SortTh>
                                        <SortTh field="phone" order={order} className="w-px">
                                            {t('customers.phone')}
                                        </SortTh>
                                        <SortTh field="email" order={order} className="w-px">
                                            {t('customers.email')}
                                        </SortTh>
                                        {can_manage && (
                                            <th className={`${th} text-end`}>
                                                <span className="sr-only">{t('app.actions')}</span>
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {customers.data.map((customer) => (
                                        <Row key={customer.id} href={`/customers/${customer.id}`}>
                                            <td className={`${td} w-full max-w-0`}>
                                                <Identity customer={customer} />
                                            </td>
                                            <td className={`${td} w-px whitespace-nowrap`}>
                                                <WhatsApp phone={customer.phone} />
                                            </td>
                                            <td className={`${td} w-px whitespace-nowrap text-muted`}>
                                                {customer.email ? <Ltr>{customer.email}</Ltr> : '—'}
                                            </td>
                                            {can_manage && (
                                                <td className={td}>
                                                    <div className="flex justify-end gap-1">
                                                        <Actions
                                                            customer={customer}
                                                            onEdit={() => setDialog(customer)}
                                                        />
                                                    </div>
                                                </td>
                                            )}
                                        </Row>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={customers.data.map((customer) => (
                            <ItemCard key={customer.id} href={`/customers/${customer.id}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <Identity customer={customer} />
                                    {can_manage && (
                                        <div className="-my-2 -me-2 flex shrink-0">
                                            <Actions customer={customer} />
                                        </div>
                                    )}
                                </div>
                                {(!isPlaceholderPhone(customer.phone) || customer.email) && (
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                                        <WhatsApp phone={customer.phone} />
                                        {customer.email && (
                                            <span className="flex items-center gap-1.5 text-xs text-muted">
                                                <Mail aria-hidden className="size-3.5" />
                                                <Ltr>{customer.email}</Ltr>
                                            </span>
                                        )}
                                    </div>
                                )}
                            </ItemCard>
                        ))}
                    />
                )}

                <Pagination page={customers} />
            </Card>
            <CustomerDialog
                open={dialog !== null}
                customer={typeof dialog === 'object' ? dialog : null}
                companies={companies}
                onClose={() => setDialog(null)}
            />
        </AppLayout>
    );
}

function Identity({ customer }: { customer: Customer }) {
    const { t } = useLocale();
    const initials = customer.name.trim().slice(0, 1);

    return (
        <Link href={`/customers/${customer.id}`} className="group flex min-h-11 min-w-0 items-center gap-3">
            <span
                aria-hidden
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-canvas font-semibold text-muted dark:bg-white/10"
            >
                {initials}
            </span>
            <div className="min-w-0">
                <p className="truncate font-semibold group-hover:text-brand-text group-hover:underline">
                    {customer.name}
                </p>
                <p className="truncate text-xs text-muted">
                    {customer.kind === 'person_in_company'
                        ? customer.company_name
                        : t(`customers.kind.${customer.kind}`)}
                </p>
            </div>
        </Link>
    );
}

function Actions({ customer, onEdit }: { customer: Customer; onEdit?: () => void }) {
    const { t } = useLocale();
    const archive = `/customers/${customer.id}/archive`;

    return (
        <>
            {onEdit && <IconButton icon={Pencil} label={t('app.edit')} onClick={onEdit} />}
            {customer.archived_at ? (
                <IconButton
                    icon={ArchiveRestore}
                    label={t('customers.restore')}
                    onClick={() => router.delete(archive, { preserveScroll: true })}
                />
            ) : (
                <IconButton
                    icon={Archive}
                    label={t('customers.archive')}
                    className="hover:bg-danger-soft hover:text-danger-text"
                    onClick={() =>
                        confirmAction(
                            t('customers.archive_confirm', { name: customer.name }),
                            () => router.post(archive, {}, { preserveScroll: true }),
                            { confirmLabel: t('customers.archive'), danger: true },
                        )
                    }
                />
            )}
        </>
    );
}
