import { Form, Link } from '@inertiajs/react';
import { Check } from 'lucide-react';

import { SuggestInput } from '@/components/Combobox';
import { FormDialog } from '@/components/FormDialog';
import { Toggle } from '@/components/Toggle';
import { Button, Field, Input, MoneyInput, Segmented, Select } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { moneyInput } from '@/lib/money';
import type { Product, ProductType, Unit } from '@/types';

const types: ProductType[] = ['product', 'service'];

/**
 * Adds a product, or edits one, in a dialog. A new product is flashed back as `product` so the page that opened the
 * dialog can pick it.
 */
export function ProductDialog({
    product,
    name,
    categories,
    units,
    unitSettings = false,
    onClose,
}: {
    product: Product | 'new' | null;
    /** What a new product's name starts as. */
    name?: string;
    categories: string[];
    units: Unit[];
    /** Links to the units settings; off where leaving the page would lose what is being typed. */
    unitSettings?: boolean;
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
                    options={{ preserveState: true, preserveScroll: true }}
                    onSuccess={close}
                >
                    {({ errors, processing }) => (
                        <div className="grid gap-4">
                            <Field label={t('products.name')} error={errors.name} tour="product.name">
                                <Input name="name" defaultValue={existing?.name ?? name} required autoFocus />
                            </Field>

                            <div data-tour="product.category" className="grid gap-4 sm:grid-cols-2">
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

                            <div data-tour="product.price" className="grid gap-4 sm:grid-cols-2">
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
                                    {unitSettings && (
                                        <Link
                                            href="/settings/units"
                                            className="mt-1.5 inline-block text-sm text-brand-text"
                                        >
                                            {t('units.title')}
                                        </Link>
                                    )}
                                </Field>
                            </div>

                            <div data-tour="product.active">
                                <Toggle
                                    name="is_active"
                                    value="1"
                                    label={t('products.active')}
                                    defaultChecked={existing?.is_active ?? true}
                                />
                            </div>

                            <div className="flex items-center gap-3">
                                <Button icon={Check} disabled={processing} data-tour="product.save">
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
