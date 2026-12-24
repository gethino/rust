import { router } from '@inertiajs/react';
import { Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';

import { confirmAction } from '@/components/ConfirmDialog';
import { Badge, Card, IconButton, IconLink, LinkButton } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { useLocale } from '@/lib/i18n';
import type { Role } from '@/types';

export default function RolesIndex({ roles }: { roles: Role[] }) {
    const { t, tRole } = useLocale();
    const isOwner = (role: Role) => role.is_system && role.name === 'Owner';

    return (
        <SettingsLayout
            title={t('roles.title')}
            subtitle={t('roles.subtitle')}
            actions={
                <LinkButton href="/settings/roles/create" icon={Plus} data-tour="role.add">
                    {t('roles.new')}
                </LinkButton>
            }
        >
            <Card tour="role.list">
                <ul className="divide-y divide-line">
                    {roles.map((role) => (
                        <li key={role.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                                <ShieldCheck aria-hidden className="size-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-2 font-semibold">
                                    {tRole(role.name)}
                                    {role.is_system && <Badge>{t('roles.system')}</Badge>}
                                </p>
                                <p className="text-sm text-muted">
                                    {isOwner(role)
                                        ? t('roles.all_permissions')
                                        : t('roles.permission_count', { count: role.permissions.length })}
                                </p>
                            </div>
                            {!isOwner(role) && (
                                <IconLink
                                    icon={Pencil}
                                    label={t('app.edit')}
                                    href={`/settings/roles/${role.id}/edit`}
                                />
                            )}
                            {!role.is_system && (
                                <IconButton
                                    icon={Trash2}
                                    label={t('app.delete')}
                                    className="hover:bg-danger-soft hover:text-danger-text"
                                    onClick={() =>
                                        confirmAction(
                                            t('roles.delete_confirm', { name: tRole(role.name) }),
                                            () => router.delete(`/settings/roles/${role.id}`),
                                            { confirmLabel: t('app.delete'), danger: true },
                                        )
                                    }
                                />
                            )}
                        </li>
                    ))}
                </ul>
            </Card>
        </SettingsLayout>
    );
}
