import { Form, Link } from '@inertiajs/react';
import { BriefcaseBusiness, Check, Package, Pencil, Plus, Ruler } from 'lucide-react';
import { useState } from 'react';

import { SuggestInput } from '@/components/Combobox';
import { FormDialog } from '@/components/FormDialog';
import { Toggle } from '@/components/Toggle';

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
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Field,
    IconButton,
    Input,
    LinkButton,
    Ltr,
    MoneyInput,
    Segmented,
    Select,
} from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney, moneyInput } from '@/lib/money';
import type { Paginator, Product, ProductType, Unit } from '@/types';

interface Props {
    products: Paginator<Product>;
    filters: { q: string; inactive: boolean; sort: string | null; dir: 'asc' | 'desc' | null };
    units: Unit[];
    categories: string[];
    can_manage: boolean;
}

export default function ProductsIndex({ products, filters, units, categories, can_manage }: Props) {
    const { t, unitName } = useLocale();
    const unit = (product: Product) => {
        const found = units.find((candidate) => candidate.id === product.unit_id);

        return found ? unitName(found) : '';
    };
    const [layout, setLayout] = useListLayout();
    const order = { sort: filters.sort ?? 'name', dir: filters.dir ?? 'asc' } as const;
    const search = filters.q ? `&q=${encodeURIComponent(filters.q)}` : '';
    const [editing, setEditing] = useState<Product | 'new' | null>(null);
    const edit = (product: Product) =>
        can_manage && <IconButton icon={Pencil} label={t('app.edit')} onClick={() => setEditing(product)} />;
    const open = (product: Product) => (can_manage ? () => setEditing(product) : undefined);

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
                        <Button icon={Plus} onClick={() => setEditing('new')}>
                            {t('products.new')}
                        </Button>
                    </>
                )
            }
        >
            <Card flush>
                <ListToolbar
                    action="/products"
                    query={filters.q}
                    placeholder={t('products.search')}
                    keep={{
                        ...(filters.inactive ? { inactive: 'true' } : {}),
                        ...(filters.sort ? { sort: order.sort, dir: order.dir } : {}),
                    }}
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
                    <SortSelect
                        cards={layout === 'cards'}
                        order={order}
                        fields={[
                            { field: 'name', label: t('products.name') },
                            { field: 'type', label: t('products.type') },
                            { field: 'price', label: t('products.price') },
                        ]}
                    />
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {products.data.length === 0 ? (
                    <EmptyState
                        icon={Package}
                        action={
                            !filters.q &&
                            !filters.inactive &&
                            can_manage && (
                                <Button icon={Plus} onClick={() => setEditing('new')}>
                                    {t('products.new')}
                                </Button>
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
                                        <SortTh field="name" order={order}>
                                            {t('products.name')}
                                        </SortTh>
                                        <SortTh field="type" order={order} className="w-px">
                                            {t('products.type')}
                                        </SortTh>
                                        <th className={`${th} w-px`}>{t('products.scale')}</th>
                                        <SortTh field="price" order={order} className="w-px text-end">
                                            {t('products.price')}
                                        </SortTh>
                                        {can_manage && (
                                            <th className={th}>
                                                <span className="sr-only">{t('app.actions')}</span>
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.data.map((product) => (
                                        <Row key={product.id} onOpen={open(product)}>
                                            <td className={td}>
                                                <Identity product={product} />
                                            </td>
                                            <td className={`${td} w-px`}>
                                                <TypeBadge product={product} />
                                            </td>
                                            <td className={`${td} w-px whitespace-nowrap text-muted`}>
                                                {unit(product)}
                                            </td>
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
                            <ItemCard key={product.id} onOpen={open(product)}>
                                <div className="flex items-center justify-between gap-3">
                                    <Identity
                                        product={product}
                                        subtitle={[unit(product), product.category].filter(Boolean).join(' · ')}
                                    />
                                    <p className="shrink-0 text-end font-bold">
                                        {product.default_price === 0 ? (
                                            <span className="text-sm font-medium text-muted">
                                                {t('products.no_price')}
                                            </span>
                                        ) : (
                                            <>
                                                <Ltr>{formatMoney(product.default_price, true)}</Ltr>{' '}
                                                <span className="text-xs font-semibold text-muted">
                                                    {t('app.currency')}
                                                </span>
                                            </>
                                        )}
                                    </p>
                                </div>
                            </ItemCard>
                        ))}
                    />
                )}

                <Pagination page={products} />
            </Card>

            <ProductDialog product={editing} categories={categories} units={units} onClose={() => setEditing(null)} />
        </AppLayout>
    );
}

const types: ProductType[] = ['product', 'service'];

function ProductDialog({
    product,
    categories,
    units,
    onClose,
}: {
    product: Product | 'new' | null;
    categories: string[];
    units: Unit[];
    onClose: () => void;
}) {
    const { t, unitName } = useLocale();
    const existing = typeof product === 'object' ? product : null;

    return (
        <FormDialog open={product !== null} onClose={onClose} title={existing ? t('products.edit') : t('products.new')}>
            {(close) => (
                <Form
                    action={existing ? `/products/${existing.id}` : '/products'}
                    method={existing ? 'put' : 'post'}
                    onSuccess={close}
                >
                    {({ errors, processing }) => (
                        <div className="grid gap-4">
                            <Field label={t('products.name')} error={errors.name}>
                                <Input name="name" defaultValue={existing?.name} required autoFocus />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('products.category')} error={errors.category}>
                                    <SuggestInput
                                        name="category"
                                        defaultValue={existing?.category ?? ''}
                                        suggestions={categories}
                                        maxLength={100}
                                        label={t('products.category')}
                                    />
                                </Field>
                                <Field label={t('products.type')} error={errors.product_type}>
                                    <Segmented
                                        name="product_type"
                                        label={t('products.type')}
                                        defaultValue={existing?.product_type ?? 'product'}
                                        options={types.map((type) => ({
                                            value: type,
                                            label: t(`products.type.${type}`),
                                        }))}
                                    />
                                </Field>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field
                                    label={`${t('products.price')} (${t('app.currency')})`}
                                    error={errors.default_price}
                                >
                                    <MoneyInput
                                        name="default_price"
                                        className="tabular-nums"
                                        defaultValue={existing ? moneyInput(existing.default_price, true) : ''}
                                        placeholder="0"
                                        required
                                    />
                                </Field>
                                <Field label={t('products.scale')} error={errors.unit_id}>
                                    <Select name="unit_id" defaultValue={existing?.unit_id ?? units[0]?.id}>
                                        {units.map((unit) => (
                                            <option key={unit.id} value={unit.id}>
                                                {unitName(unit)}
                                            </option>
                                        ))}
                                    </Select>
                                    <Link
                                        href="/settings/units"
                                        className="mt-1.5 inline-block text-sm text-brand-text"
                                    >
                                        {t('units.title')}
                                    </Link>
                                </Field>
                            </div>

                            <Toggle
                                name="is_active"
                                value="1"
                                label={t('products.active')}
                                defaultChecked={existing?.is_active ?? true}
                            />

                            <div className="flex items-center gap-3">
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                                <Button type="button" variant="ghost" onClick={close}>
                                    {t('app.cancel')}
                                </Button>
                            </div>
                        </div>
                    )}
                </Form>
            )}
        </FormDialog>
    );
}

function Identity({ product, subtitle }: { product: Product; subtitle?: string }) {
    const Icon = product.product_type === 'service' ? BriefcaseBusiness : Package;

    return (
        <div className="flex min-w-0 items-center gap-3">
            <span
                aria-hidden
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-muted dark:bg-white/10"
            >
                <Icon className="size-5" />
            </span>
            <div className="min-w-0">
                <p className="truncate font-semibold">{product.name}</p>
                {(subtitle ?? product.category) && (
                    <p className="truncate text-xs text-muted">{subtitle ?? product.category}</p>
                )}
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
            <Ltr>{formatMoney(product.default_price, true)}</Ltr> {t('app.currency')}
        </>
    );
}
