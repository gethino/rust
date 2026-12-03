import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Card, LinkButton, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Paginator, Product } from '@/types';

interface Props {
    products: Paginator<Product>;
    filters: { q: string; inactive: boolean };
    can_manage: boolean;
}

export default function ProductsIndex({ products, filters, can_manage }: Props) {
    const { t } = useLocale();
    const search = filters.q ? `&q=${encodeURIComponent(filters.q)}` : '';

    return (
        <AppLayout title={t('products.title')}>
            <ListToolbar
                action="/products"
                query={filters.q}
                placeholder={t('products.search')}
                keep={filters.inactive ? { inactive: 'true' } : {}}
                tabs={[
                    {
                        label: t('products.active_list'),
                        href: `/products?inactive=false${search}`,
                        active: !filters.inactive,
                    },
                    {
                        label: t('products.inactive_list'),
                        href: `/products?inactive=true${search}`,
                        active: filters.inactive,
                    },
                ]}
                create={can_manage && <LinkButton href="/products/create">{t('products.new')}</LinkButton>}
            />

            <Card>
                {products.data.length === 0 ? (
                    <p className="py-6 text-center text-muted">{filters.q ? t('app.no_results') : t('app.empty')}</p>
                ) : (
                    <ul className="divide-y divide-line">
                        {products.data.map((product) => (
                            <li
                                key={product.id}
                                className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">{product.name}</p>
                                    <p className="text-sm text-muted">
                                        {[product.category, t(`products.type.${product.product_type}`)]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                </div>
                                <p className="text-end text-sm">
                                    <span className="font-medium">
                                        <Ltr>{formatMoney(product.default_price)}</Ltr> {t('app.currency')}
                                    </span>
                                    <span className="block text-muted">
                                        {t('products.per', { scale: t(`scale.${product.scale}`) })}
                                    </span>
                                </p>
                                {can_manage && (
                                    <LinkButton variant="secondary" href={`/products/${product.id}/edit`}>
                                        {t('app.edit')}
                                    </LinkButton>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <Pagination page={products} />
        </AppLayout>
    );
}
