import { Form, router } from '@inertiajs/react';
import { Package, Plus, Ruler, Trash2 } from 'lucide-react';

import { Button, Card, Field, Input, LinkButton } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Unit } from '@/types';

interface UnitRow extends Unit {
    /** Products and invoice lines using it; a unit in use can be renamed but not deleted. */
    uses: number;
}

export default function Units({ units }: { units: UnitRow[] }) {
    const { t, unitName } = useLocale();

    return (
        <AppLayout
            title={t('units.title')}
            subtitle={t('units.subtitle')}
            actions={
                <LinkButton href="/products" icon={Package} variant="secondary">
                    {t('app.products')}
                </LinkButton>
            }
        >
            <Card title={t('units.add')} icon={Plus}>
                <Form
                    action="/settings/units"
                    method="post"
                    resetOnSuccess
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('units.name_ar')} error={errors.name_ar}>
                                <Input name="name_ar" required maxLength={50} />
                            </Field>
                            <Field label={t('units.name_en')} error={errors.name_en}>
                                <Input name="name_en" dir="ltr" required maxLength={50} />
                            </Field>
                            <Button icon={Plus} disabled={processing}>
                                {t('units.add')}
                            </Button>
                        </>
                    )}
                </Form>
            </Card>

            <Card title={t('units.title')} icon={Ruler}>
                <ul className="divide-y divide-line">
                    {units.map((unit) => (
                        <li key={unit.id} className="py-3 first:pt-0 last:pb-0">
                            <Form
                                action={`/settings/units/${unit.id}`}
                                method="put"
                                options={{ preserveScroll: true }}
                                className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <Field label={t('units.name_ar')} error={errors.name_ar}>
                                            <Input name="name_ar" defaultValue={unit.name_ar} required maxLength={50} />
                                        </Field>
                                        <Field label={t('units.name_en')} error={errors.name_en}>
                                            <Input
                                                name="name_en"
                                                dir="ltr"
                                                defaultValue={unit.name_en}
                                                required
                                                maxLength={50}
                                            />
                                        </Field>
                                        <Button variant="secondary" disabled={processing}>
                                            {t('app.save')}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="danger"
                                            icon={Trash2}
                                            disabled={unit.uses > 0}
                                            title={unit.uses > 0 ? t('units.in_use', { count: unit.uses }) : undefined}
                                            onClick={() =>
                                                confirm(t('units.delete_confirm', { name: unitName(unit) })) &&
                                                router.delete(`/settings/units/${unit.id}`, { preserveScroll: true })
                                            }
                                        >
                                            {t('app.delete')}
                                        </Button>
                                    </>
                                )}
                            </Form>
                        </li>
                    ))}
                </ul>
                <p className="mt-4 text-sm text-muted">{t('units.hint')}</p>
            </Card>
        </AppLayout>
    );
}
