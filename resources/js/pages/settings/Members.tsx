import { Form, router } from '@inertiajs/react';
import { Copy, MailPlus, Send, Trash2, UserMinus } from 'lucide-react';
import { useState } from 'react';

import { confirmAction, notify } from '@/components/ConfirmDialog';
import { Button, Card, Field, Input, Ltr, Select } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { useLocale } from '@/lib/i18n';
import type { Role } from '@/types';

interface Member {
    id: number;
    name: string;
    email: string;
    roleId: number;
    roleName: string;
    isOwner: boolean;
    isYou: boolean;
}

interface Invitation {
    id: number;
    email: string;
    roleName: string;
    expiresAt: string;
    pending: boolean;
    url: string;
}

interface Props {
    members: Member[];
    invitations: Invitation[];
    roles: Role[];
    canManageOwners: boolean;
}

export default function Members({ members, invitations, roles, canManageOwners }: Props) {
    const { t, tMessage, tRole } = useLocale();
    const assignable = roles.filter((role) => canManageOwners || !(role.is_system && role.name === 'Owner'));

    return (
        <SettingsLayout title={t('members.title')} subtitle={t('members.subtitle')}>
            <Card>
                <ul className="divide-y divide-line">
                    {members.map((member) => {
                        const locked = member.isOwner && !canManageOwners;

                        return (
                            <li
                                key={member.id}
                                className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center"
                            >
                                <div className="min-w-0">
                                    <p className="truncate font-medium">
                                        {member.name}
                                        {member.isYou && (
                                            <span className="ms-2 text-xs text-muted">({t('app.you')})</span>
                                        )}
                                    </p>
                                    <p className="truncate text-sm text-muted">
                                        <Ltr>{member.email}</Ltr>
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <Select
                                        aria-label={t('members.role')}
                                        defaultValue={member.roleId}
                                        disabled={locked}
                                        onChange={(event) =>
                                            router.put(
                                                `/settings/members/${member.id}`,
                                                { role_id: Number(event.target.value) },
                                                {
                                                    preserveScroll: true,
                                                    onError: (errors) =>
                                                        errors.role_id && notify(tMessage(errors.role_id)),
                                                },
                                            )
                                        }
                                        className="sm:w-44"
                                    >
                                        {(locked ? roles : assignable).map((role) => (
                                            <option key={role.id} value={role.id}>
                                                {tRole(role.name)}
                                            </option>
                                        ))}
                                    </Select>
                                    {!locked && !member.isYou && (
                                        <Button
                                            type="button"
                                            variant="danger"
                                            icon={UserMinus}
                                            onClick={() =>
                                                confirmAction(
                                                    t('members.remove_confirm', { name: member.name }),
                                                    () =>
                                                        router.delete(`/settings/members/${member.id}`, {
                                                            preserveScroll: true,
                                                        }),
                                                    { confirmLabel: t('members.remove'), danger: true },
                                                )
                                            }
                                        >
                                            {t('members.remove')}
                                        </Button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </Card>

            <Card title={t('members.invite')} icon={MailPlus}>
                <Form
                    action="/settings/invitations"
                    method="post"
                    resetOnSuccess={['email']}
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('auth.email')} error={errors.email}>
                                <Input type="email" name="email" dir="ltr" required />
                            </Field>
                            <Field label={t('members.role')} error={errors.role_id}>
                                <Select name="role_id" defaultValue={assignable.at(-1)?.id}>
                                    {assignable.map((role) => (
                                        <option key={role.id} value={role.id}>
                                            {tRole(role.name)}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Button icon={Send} disabled={processing}>
                                {t('members.send_invite')}
                            </Button>
                        </>
                    )}
                </Form>
            </Card>

            {invitations.length > 0 && (
                <Card title={t('members.pending')}>
                    <ul className="divide-y divide-line">
                        {invitations.map((invitation) => (
                            <InvitationRow key={invitation.id} invitation={invitation} />
                        ))}
                    </ul>
                </Card>
            )}
        </SettingsLayout>
    );
}

function InvitationRow({ invitation }: { invitation: Invitation }) {
    const { locale, t, tRole } = useLocale();
    const [copied, setCopied] = useState(false);
    const expires = new Date(invitation.expiresAt).toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB');

    return (
        <li className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0">
                <p className="truncate font-medium">
                    <Ltr>{invitation.email}</Ltr>
                </p>
                <p className="text-sm text-muted">
                    {tRole(invitation.roleName)} ·{' '}
                    {invitation.pending ? t('members.expires', { date: expires }) : t('members.expired')}
                </p>
            </div>
            <div className="flex flex-wrap gap-2">
                {invitation.pending && (
                    <Button
                        type="button"
                        variant="secondary"
                        icon={Copy}
                        onClick={() => void navigator.clipboard.writeText(invitation.url).then(() => setCopied(true))}
                    >
                        {copied ? t('members.copied') : t('members.copy_link')}
                    </Button>
                )}
                <Button
                    type="button"
                    variant="secondary"
                    icon={Send}
                    onClick={() =>
                        router.post(`/settings/invitations/${invitation.id}/resend`, {}, { preserveScroll: true })
                    }
                >
                    {t('members.resend')}
                </Button>
                <Button
                    type="button"
                    variant="danger"
                    icon={Trash2}
                    onClick={() => router.delete(`/settings/invitations/${invitation.id}`, { preserveScroll: true })}
                >
                    {t('members.revoke')}
                </Button>
            </div>
        </li>
    );
}
