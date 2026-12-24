import { Form } from '@inertiajs/react';
import { Banknote, Check, Landmark, Puzzle } from 'lucide-react';

import { Toggle } from '@/components/Toggle';
import { Button, Card, EmptyState, Segmented } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import type { PaymentMethod } from '@/types';

interface Props {
    modules: { module: string; enabled: boolean }[];
    payment_methods: PaymentMethod[];
    pos_payment_methods: PaymentMethod[];
    register_count_mode: 'total' | 'denominations';
}

export default function Modules({ modules, payment_methods, pos_payment_methods, register_count_mode }: Props) {
    const { t } = useLocale();

    return (
        <SettingsLayout title={t('modules.title')} subtitle={t('modules.subtitle')}>
            {modules.length === 0 ? (
                <Card tour="module.toggle">
                    <EmptyState icon={Puzzle}>{t('modules.empty')}</EmptyState>
                </Card>
            ) : (
                <Form action="/settings/modules" method="put" options={{ preserveScroll: true }}>
                    {({ processing }) => (
                        <div className="grid gap-4">
                            <Card title={t('modules.title')} icon={Puzzle} tour="module.toggle">
                                <div className="grid gap-4">
                                    {modules.map(({ module, enabled }) => (
                                        <div key={module}>
                                            <Toggle
                                                name="modules[]"
                                                value={module}
                                                label={t(`module.${module}` as TranslationKey)}
                                                defaultChecked={enabled}
                                            />
                                            <p className="ps-15 text-sm text-muted">
                                                {t(`module.${module}.hint` as TranslationKey)}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            {modules.some(({ module }) => module === 'pos') && (
                                <Card title={t('modules.payment_methods')} icon={Banknote} tour="module.methods">
                                    <p className="text-sm text-muted">{t('modules.payment_methods_hint')}</p>
                                    {payment_methods.map((method) => (
                                        <Toggle
                                            key={method}
                                            name="pos_payment_methods[]"
                                            value={method}
                                            label={t(`payments.method.${method}`)}
                                            defaultChecked={pos_payment_methods.includes(method)}
                                            disabled={method === 'cash'}
                                        />
                                    ))}
                                </Card>
                            )}

                            {modules.some(({ module }) => module === 'pos') && (
                                <Card title={t('modules.register_count')} icon={Landmark} tour="module.count">
                                    <div className="grid gap-3">
                                        <p className="text-sm text-muted">{t('modules.register_count_hint')}</p>
                                        <Segmented
                                            name="register_count_mode"
                                            label={t('modules.register_count')}
                                            defaultValue={register_count_mode}
                                            options={[
                                                { value: 'total', label: t('modules.count_total') },
                                                { value: 'denominations', label: t('modules.count_denominations') },
                                            ]}
                                        />
                                    </div>
                                </Card>
                            )}

                            <div>
                                <Button icon={Check} disabled={processing} data-tour="module.save">
                                    {t('account.save')}
                                </Button>
                            </div>
                        </div>
                    )}
                </Form>
            )}
        </SettingsLayout>
    );
}
