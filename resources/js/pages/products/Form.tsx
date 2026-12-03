import { Form } from '@inertiajs/react';
import { Check } from 'lucide-react';

import { Toggle } from '@/components/Toggle';
import { Button, Card, Field, Input, LinkButton, Select } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { moneyInput } from '@/lib/money';
import type { Product, ProductType, Scale } from '@/types';

interface Props {
    product: Product | null;
    categories: string[];
    scales: Scale[];
}

const types: ProductType[] = ['product', 'service'];

export default function ProductForm({ product, categories, scales }: Props) {
    const { t } = useLocale();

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
                                    <Input name="category" list="categories" defaultValue={product?.category ?? ''} />
                                    <datalist id="categories">
                                        {categories.map((category) => (
                                            <option key={category} value={category} />
                                        ))}
                                    </datalist>
                                </Field>
                                <Field label={t('products.type')} error={errors.product_type}>
                                    <Select name="product_type" defaultValue={product?.product_type ?? 'product'}>
                                        {types.map((type) => (
                                            <option key={type} value={type}>
                                                {t(`products.type.${type}`)}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field
                                    label={`${t('products.price')} (${t('app.currency')})`}
                                    error={errors.default_price}
                                >
                                    <Input
                                        name="default_price"
                                        dir="ltr"
                                        inputMode="decimal"
                                        className="tabular-nums"
                                        defaultValue={product ? moneyInput(product.default_price) : ''}
                                        placeholder="0.000"
                                        required
                                    />
                                </Field>
                                <Field label={t('products.scale')} error={errors.scale}>
                                    <Select name="scale" defaultValue={product?.scale ?? 'piece'}>
                                        {scales.map((scale) => (
                                            <option key={scale} value={scale}>
                                                {t(`scale.${scale}`)}
                                            </option>
                                        ))}
                                    </Select>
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
        </AppLayout>
    );
}
