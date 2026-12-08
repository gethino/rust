import { BriefcaseBusiness, Package, Pencil, Plus, Ruler } from 'lucide-react';

import { ItemCard, LayoutSwitch, ListView, Row, td, th, useListLayout } from '@/components/ListView';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { Badge, Card, EmptyState, IconLink, LinkButton, Ltr } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Paginator, Product, Unit } from '@/types';

interface Props {
    products: Paginator<Product>;
    filters: { q: string; inactive: boolean };
    units: Unit[];
    can_manage: boolean;
}

export default function ProductsIndex({ products, filters, units, can_manage }: Props) {
    const { t, unitName } = useLocale();
    const unit = (product: Product) => {
        const found = units.find((candidate) => candidate.id === product.unit_id);

        return found ? unitName(found) : '';
    };
    const [layout, setLayout] = useListLayout();
    const search = filters.q ? `&q=${encodeURIComponent(filters.q)}` : '';
    const edit = (product: Product) =>
        can_manage && <IconLink icon={Pencil} label={t('app.edit')} href={`/products/${product.id}/edit`} />;

    return (
        <AppLayout
            title={t('products.title')}
            subtitle={t('products.subtitle')}
            actions={
                can_manage && (
                    <>
                        <LinkButton href="/settings/units" icon={Ruler} variant="secondary">
                            {t('units.title')}
                        </LinkButton>
                        <LinkButton href="/products/create" icon={Plus}>
                            {t('products.new')}
                        </LinkButton>
                    </>
                )
            }
        >
            <Card flush>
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
                >
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {products.data.length === 0 ? (
                    <EmptyState
                        icon={Package}
                        action={
                            !filters.q &&
                            !filters.inactive &&
                            can_manage && (
                                <LinkButton href="/products/create" icon={Plus}>
                                    {t('products.new')}
                                </LinkButton>
                            )
                        }
                    >
                        {filters.q || filters.inactive ? t('app.no_results') : t('products.empty')}
                    </EmptyState>
                ) : (
                    <ListView
                        layout={layout}
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('products.name')}</th>
                                        <th className={th}>{t('products.type')}</th>
                                        <th className={th}>{t('products.scale')}</th>
                                        <th className={`${th} text-end`}>{t('products.price')}</th>
                                        {can_manage && (
                                            <th className={th}>
                                                <span className="sr-only">{t('app.actions')}</span>
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.data.map((product) => (
                                        <Row key={product.id} href={can_manage ? `/products/${product.id}/edit` : null}>
                                            <td className={td}>
                                                <Identity product={product} />
                                            </td>
                                            <td className={td}>
                                                <TypeBadge product={product} />
                                            </td>
                                            <td className={`${td} text-muted`}>{unit(product)}</td>
                                            <td className={`${td} text-end font-semibold whitespace-nowrap`}>
                                                <Price product={product} />
                                            </td>
                                            {can_manage && <td className={`${td} text-end`}>{edit(product)}</td>}
                                        </Row>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={products.data.map((product) => (
                            <ItemCard key={product.id} href={can_manage ? `/products/${product.id}/edit` : null}>
                                <div className="flex items-start justify-between gap-2">
                                    <Identity product={product} />
                                    {can_manage && <div className="-my-1.5 -me-2">{edit(product)}</div>}
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <TypeBadge product={product} />
                                    <p className="text-end">
                                        <span className="font-semibold">
                                            <Price product={product} />
                                        </span>
                                        <span className="block text-xs text-muted">
                                            {t('products.per', { scale: unit(product) })}
                                        </span>
                                    </p>
                                </div>
                            </ItemCard>
                        ))}
                    />
                )}

                <Pagination page={products} />
            </Card>
        </AppLayout>
    );
}

function Identity({ product }: { product: Product }) {
    const Icon = product.product_type === 'service' ? BriefcaseBusiness : Package;

    return (
        <div className="flex min-w-0 items-center gap-3">
            <span
                aria-hidden
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
            >
                <Icon className="size-5" />
            </span>
            <div className="min-w-0">
                <p className="truncate font-semibold">{product.name}</p>
                {product.category && <p className="truncate text-xs text-muted">{product.category}</p>}
            </div>
        </div>
    );
}

function TypeBadge({ product }: { product: Product }) {
    const { t } = useLocale();

    return (
        <Badge tone={product.product_type === 'service' ? 'info' : 'gray'}>
            {t(`products.type.${product.product_type}`)}
        </Badge>
    );
}

function Price({ product }: { product: Product }) {
    const { t } = useLocale();

    return (
        <>
            <Ltr>{formatMoney(product.default_price)}</Ltr> {t('app.currency')}
        </>
    );
}
