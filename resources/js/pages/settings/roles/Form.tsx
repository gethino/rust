import { Form } from '@inertiajs/react';
import { Check, ShieldCheck } from 'lucide-react';

import { Toggle } from '@/components/Toggle';
import { Button, Card, Field, Input, LinkButton } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import type { Permission, Role } from '@/types';

export default function RoleForm({ role, permissions }: { role: Role | null; permissions: Permission[] }) {
    const { t, tRole } = useLocale();
    const groups = Map.groupBy(permissions, (permission) => permission.split('.')[0]);

    return (
        <SettingsLayout
            title={role ? tRole(role.name) : t('roles.new')}
            parent={{ label: t('roles.title'), href: '/settings/roles' }}
        >
            <Form
                action={role ? `/settings/roles/${role.id}` : '/settings/roles'}
                method={role ? 'put' : 'post'}
                className="grid gap-4"
            >
                {({ errors, processing }) => (
                    <>
                        <Card tour="role.name">
                            <Field label={t('roles.name')} error={errors.name}>
                                <Input
                                    name="name"
                                    defaultValue={role ? tRole(role.name) : undefined}
                                    readOnly={role?.is_system}
                                    required
                                    maxLength={50}
                                />
                            </Field>
                        </Card>

                        <Card title={t('roles.permissions')} icon={ShieldCheck} tour="role.permissions">
                            <div className="grid gap-6 sm:grid-cols-2">
                                {[...groups].map(([group, keys]) => (
                                    <fieldset key={group}>
                                        <legend className="mb-1 text-sm font-semibold text-muted">
                                            {t(`group.${group}` as TranslationKey)}
                                        </legend>
                                        {keys.map((permission) => (
                                            <Toggle
                                                key={permission}
                                                name="permissions[]"
                                                value={permission}
                                                label={t(`permission.${permission}` as TranslationKey)}
                                                defaultChecked={role?.permissions.includes(permission)}
                                            />
                                        ))}
                                    </fieldset>
                                ))}
                            </div>
                        </Card>

                        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
                            <Button icon={Check} disabled={processing} data-tour="role.save">
                                {t('app.save')}
                            </Button>
                            <LinkButton variant="ghost" href="/settings/roles">
                                {t('app.cancel')}
                            </LinkButton>
                        </div>
                    </>
                )}
            </Form>
        </SettingsLayout>
    );
}
