import { Link, router } from '@inertiajs/react';

import { Button, Card } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Role } from '@/types';

export default function RolesIndex({ roles }: { roles: Role[] }) {
    const { t, tRole } = useLocale();
    const isOwner = (role: Role) => role.is_system && role.name === 'Owner';

    return (
        <AppLayout title={t('roles.title')}>
            <Card
                actions={
                    <Link
                        href="/settings/roles/create"
                        className="inline-flex min-h-11 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-ink"
                    >
                        {t('roles.new')}
                    </Link>
                }
            >
                <ul className="divide-y divide-line">
                    {roles.map((role) => (
                        <li key={role.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1">
                                <p className="font-medium">
                                    {tRole(role.name)}
                                    {role.is_system && (
                                        <span className="ms-2 rounded bg-surface px-2 py-0.5 text-xs text-muted">
                                            {t('roles.system')}
                                        </span>
                                    )}
                                </p>
                                <p className="text-sm text-muted">
                                    {isOwner(role)
                                        ? t('roles.all_permissions')
                                        : t('roles.permission_count', { count: role.permissions.length })}
                                </p>
                            </div>
                            {!isOwner(role) && (
                                <Link
                                    href={`/settings/roles/${role.id}/edit`}
                                    className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                                >
                                    {t('app.edit')}
                                </Link>
                            )}
                            {!role.is_system && (
                                <Button
                                    type="button"
                                    variant="danger"
                                    onClick={() =>
                                        confirm(t('roles.delete_confirm', { name: tRole(role.name) })) &&
                                        router.delete(`/settings/roles/${role.id}`)
                                    }
                                >
                                    {t('app.delete')}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            </Card>
        </AppLayout>
    );
}
