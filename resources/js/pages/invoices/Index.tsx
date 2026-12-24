import { router } from '@inertiajs/react';
import { Plus, ReceiptText } from 'lucide-react';

import { InvoiceList, statusTabs, ViewSwitch } from '@/components/InvoiceList';
import { LayoutSwitch, SortSelect, useListLayout } from '@/components/ListView';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { ProjectFilter } from '@/components/ProjectField';
import { Card, EmptyState, LinkButton } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { InvoiceRow, InvoiceStatus, Paginator, ProjectOption } from '@/types';

interface Props {
    invoices: Paginator<InvoiceRow>;
    filters: {
        q: string;
        status: 'all' | InvoiceStatus;
        project: number | null;
        sort: string | null;
        dir: 'asc' | 'desc' | null;
    };
    projects: ProjectOption[];
    can_create: boolean;
    can_board: boolean;
}

export default function InvoicesIndex({ invoices, filters, projects, can_create, can_board }: Props) {
    const { t } = useLocale();
    const [layout, setLayout] = useListLayout();
    const order = { sort: filters.sort ?? 'date', dir: filters.dir ?? 'desc' } as const;
    const project: Record<string, string> = filters.project ? { project: String(filters.project) } : {};
    const status: Record<string, string> = filters.status === 'all' ? {} : { status: filters.status };
    const sorted: Record<string, string> = filters.sort ? { sort: order.sort, dir: order.dir } : {};
    const search: Record<string, string> = filters.q ? { q: filters.q } : {};

    return (
        <AppLayout
            title={t('invoices.title')}
            subtitle={t('invoices.subtitle')}
            actions={
                <>
                    {can_board && <ViewSwitch active="list" />}
                    {can_create && (
                        <LinkButton href="/invoices/create" icon={Plus} data-tour="invoice.new">
                            {t('invoices.new')}
                        </LinkButton>
                    )}
                </>
            }
        >
            <Card flush>
                <ListToolbar
                    action="/invoices"
                    query={filters.q}
                    placeholder={t('invoices.search')}
                    keep={{
                        ...status,
                        ...project,
                        ...sorted,
                    }}
                    primaryTabs={3}
                    tabs={statusTabs('/invoices', filters.status, { ...search, ...project }).map((tab) => ({
                        ...tab,
                        label: tab.status === 'all' ? t('invoices.all') : t(`invoices.status.${tab.status}`),
                    }))}
                >
                    <ProjectFilter
                        projects={projects}
                        value={filters.project}
                        onChange={(id) =>
                            router.get(
                                '/invoices',
                                { ...search, ...status, ...sorted, ...(id ? { project: id } : {}) },
                                { preserveScroll: true },
                            )
                        }
                    />
                    <SortSelect
                        cards={layout === 'cards'}
                        order={order}
                        fields={[
                            { field: 'date', label: t('invoices.issue_date') },
                            { field: 'number', label: t('invoices.number') },
                            { field: 'customer', label: t('invoices.customer') },
                            { field: 'total', label: t('invoices.total') },
                        ]}
                    />
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {invoices.data.length === 0 ? (
                    <EmptyState
                        icon={ReceiptText}
                        action={
                            !filters.q &&
                            filters.status === 'all' &&
                            !filters.project &&
                            can_create && (
                                <LinkButton href="/invoices/create" icon={Plus}>
                                    {t('invoices.new')}
                                </LinkButton>
                            )
                        }
                    >
                        {filters.q || filters.project || filters.status !== 'all'
                            ? t('app.no_results')
                            : t('invoices.empty')}
                    </EmptyState>
                ) : (
                    <InvoiceList
                        invoices={invoices.data}
                        layout={layout}
                        order={order}
                        showStatus={filters.status === 'all'}
                    />
                )}

                <Pagination page={invoices} />
            </Card>
        </AppLayout>
    );
}
