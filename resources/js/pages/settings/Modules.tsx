import { Form } from '@inertiajs/react';
import { Check, Puzzle } from 'lucide-react';

import { Toggle } from '@/components/Toggle';
import { Button, Card, EmptyState } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';

export default function Modules({ modules }: { modules: { module: string; enabled: boolean }[] }) {
    const { t } = useLocale();

    return (
        <SettingsLayout title={t('modules.title')} subtitle={t('modules.subtitle')}>
            {modules.length === 0 ? (
                <Card>
                    <EmptyState icon={Puzzle}>{t('modules.empty')}</EmptyState>
                </Card>
            ) : (
                <Form action="/settings/modules" method="put" options={{ preserveScroll: true }}>
                    {({ processing }) => (
                        <Card title={t('modules.title')} icon={Puzzle}>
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
                                <div>
                                    <Button icon={Check} disabled={processing}>
                                        {t('account.save')}
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    )}
                </Form>
            )}
        </SettingsLayout>
    );
}
