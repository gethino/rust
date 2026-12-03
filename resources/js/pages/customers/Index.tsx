import { router } from '@inertiajs/react';

import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Button, Card, LinkButton, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Customer, Paginator } from '@/types';

interface Props {
    customers: Paginator<Customer>;
    filters: { q: string; archived: boolean };
    can_manage: boolean;
}

export default function CustomersIndex({ customers, filters, can_manage }: Props) {
    const { t } = useLocale();
    const search = filters.q ? `&q=${encodeURIComponent(filters.q)}` : '';

    return (
        <AppLayout title={t('customers.title')}>
            <ListToolbar
                action="/customers"
                query={filters.q}
                placeholder={t('customers.search')}
                keep={filters.archived ? { archived: 'true' } : {}}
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
                create={can_manage && <LinkButton href="/customers/create">{t('customers.new')}</LinkButton>}
            />

            <Card>
                {customers.data.length === 0 ? (
                    <p className="py-6 text-center text-muted">{filters.q ? t('app.no_results') : t('app.empty')}</p>
                ) : (
                    <ul className="divide-y divide-line">
                        {customers.data.map((customer) => (
                            <CustomerRow key={customer.id} customer={customer} canManage={can_manage} />
                        ))}
                    </ul>
                )}
            </Card>

            <Pagination page={customers} />
        </AppLayout>
    );
}

function CustomerRow({ customer, canManage }: { customer: Customer; canManage: boolean }) {
    const { t } = useLocale();
    const archive = `/customers/${customer.id}/archive`;

    return (
        <li className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
                <p className="font-medium">{customer.name}</p>
                <p className="text-sm text-muted">
                    {customer.kind === 'person_in_company'
                        ? customer.company_name
                        : t(`customers.kind.${customer.kind}`)}
                </p>
                <a
                    href={`https://wa.me/${customer.phone.replace('+', '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center text-sm text-brand"
                    aria-label={`${t('customers.whatsapp')} ${customer.phone}`}
                >
                    <Ltr>{customer.phone}</Ltr>
                </a>
            </div>
            {canManage && (
                <div className="flex gap-2">
                    <LinkButton variant="secondary" href={`/customers/${customer.id}/edit`}>
                        {t('app.edit')}
                    </LinkButton>
                    {customer.archived_at ? (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => router.delete(archive, { preserveScroll: true })}
                        >
                            {t('customers.restore')}
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="danger"
                            onClick={() =>
                                confirm(t('customers.archive_confirm', { name: customer.name })) &&
                                router.post(archive, {}, { preserveScroll: true })
                            }
                        >
                            {t('customers.archive')}
                        </Button>
                    )}
                </div>
            )}
        </li>
    );
}
