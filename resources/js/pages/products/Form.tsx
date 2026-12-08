import { Form, Link } from '@inertiajs/react';
import { Check } from 'lucide-react';

import { Toggle } from '@/components/Toggle';
import { SuggestInput } from '@/components/Combobox';
import { Button, Card, Field, Input, LinkButton, MoneyInput, Segmented, Select } from '@/components/ui';
import ActivityToggle from '@/components/ActivityToggle';
import type { ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { moneyInput } from '@/lib/money';
import type { Product, ProductType, Unit } from '@/types';

interface Props {
    activity?: ActivityRow[];
    product: Product | null;
    categories: string[];
    units: Unit[];
}

const types: ProductType[] = ['product', 'service'];

export default function ProductForm({ activity, product, categories, units }: Props) {
    const { t, unitName } = useLocale();

    return (
        <AppLayout
            title={product ? t('products.edit') : t('products.new')}
            parent={{ label: t('products.title'), href: '/products' }}
        >
            <Form action={product ? `/products/${product.id}` : '/products'} method={product ? 'put' : 'post'}>
                {({ errors, processing }) => (
                    <Card>
                        <div className="grid gap-4">
                            <Field label={t('products.name')} error={errors.name}>
                                <Input name="name" defaultValue={product?.name} required autoFocus={!product} />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('products.category')} error={errors.category}>
                                    <SuggestInput
                                        name="category"
                                        defaultValue={product?.category ?? ''}
                                        suggestions={categories}
                                        maxLength={100}
                                        label={t('products.category')}
                                    />
                                </Field>
                                <Field label={t('products.type')} error={errors.product_type}>
                                    <Segmented
                                        name="product_type"
                                        label={t('products.type')}
                                        defaultValue={product?.product_type ?? 'product'}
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
                                        defaultValue={product ? moneyInput(product.default_price) : ''}
                                        placeholder="0.000"
                                        required
                                    />
                                </Field>
                                <Field label={t('products.scale')} error={errors.unit_id}>
                                    <Select name="unit_id" defaultValue={product?.unit_id ?? units[0]?.id}>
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
                                defaultChecked={product?.is_active ?? true}
                            />

                            <div className="flex items-center gap-3">
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                                <LinkButton variant="ghost" href="/products">
                                    {t('app.cancel')}
                                </LinkButton>
                            </div>
                        </div>
                    </Card>
                )}
            </Form>

            {product && <ActivityToggle rows={activity} />}
        </AppLayout>
    );
}
