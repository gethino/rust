import { Form, Link } from '@inertiajs/react';

import { Toggle } from '@/components/Toggle';
import { Button, Card, Field, Input } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import type { Permission, Role } from '@/types';

export default function RoleForm({ role, permissions }: { role: Role | null; permissions: Permission[] }) {
    const { t, tRole } = useLocale();
    const groups = Map.groupBy(permissions, (permission) => permission.split('.')[0]);

    return (
        <AppLayout title={role ? tRole(role.name) : t('roles.new')}>
            <Form
                action={role ? `/settings/roles/${role.id}` : '/settings/roles'}
                method={role ? 'put' : 'post'}
                className="grid gap-4"
            >
                {({ errors, processing }) => (
                    <>
                        <Card>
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

                        <Card title={t('roles.permissions')}>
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

                        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
                            <Button disabled={processing}>{t('app.save')}</Button>
                            <Link
                                href="/settings/roles"
                                className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm text-muted"
                            >
                                {t('app.cancel')}
                            </Link>
                        </div>
                    </>
                )}
            </Form>
        </AppLayout>
    );
}
