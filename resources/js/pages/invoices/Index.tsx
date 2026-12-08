import { Plus, ReceiptText } from 'lucide-react';

import { InvoiceList, statusTabs } from '@/components/InvoiceList';
import { LayoutSwitch, useListLayout } from '@/components/ListView';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Card, EmptyState, LinkButton } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { InvoiceRow, InvoiceStatus, Paginator } from '@/types';

interface Props {
    invoices: Paginator<InvoiceRow>;
    filters: { q: string; status: 'all' | InvoiceStatus };
    can_create: boolean;
}

export default function InvoicesIndex({ invoices, filters, can_create }: Props) {
    const { t } = useLocale();
    const [layout, setLayout] = useListLayout();
    const search: Record<string, string> = filters.q ? { q: filters.q } : {};

    return (
        <AppLayout
            title={t('invoices.title')}
            subtitle={t('invoices.subtitle')}
            actions={
                can_create && (
                    <LinkButton href="/invoices/create" icon={Plus}>
                        {t('invoices.new')}
                    </LinkButton>
                )
            }
        >
            <Card flush>
                <ListToolbar
                    action="/invoices"
                    query={filters.q}
                    placeholder={t('invoices.search')}
                    keep={filters.status === 'all' ? {} : { status: filters.status }}
                    tabs={statusTabs('/invoices', filters.status, search).map((tab) => ({
                        ...tab,
                        label: tab.status === 'all' ? t('invoices.all') : t(`invoices.status.${tab.status}`),
                    }))}
                >
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {invoices.data.length === 0 ? (
                    <EmptyState
                        icon={ReceiptText}
                        action={
                            !filters.q &&
                            filters.status === 'all' &&
                            can_create && (
                                <LinkButton href="/invoices/create" icon={Plus}>
                                    {t('invoices.new')}
                                </LinkButton>
                            )
                        }
                    >
                        {filters.q || filters.status !== 'all' ? t('app.no_results') : t('invoices.empty')}
                    </EmptyState>
                ) : (
                    <InvoiceList invoices={invoices.data} layout={layout} showStatus={filters.status === 'all'} />
                )}

                <Pagination page={invoices} />
            </Card>
        </AppLayout>
    );
}
