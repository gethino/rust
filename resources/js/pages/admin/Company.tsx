import { Form, router, usePage } from '@inertiajs/react';
import { Copy, LogIn, MailPlus, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';

import { Toggle } from '@/components/Toggle';
import GeneratedPassword from '@/components/GeneratedPassword';
import InvitationLink from '@/components/InvitationLink';
import { Badge, Button, Card, Field, Input, Ltr, NameInput, Select } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { translate, useLocale } from '@/lib/i18n';
import type { Locale } from '@/types';

interface Props {
    company: {
        id: number;
        name: string;
        slug: string;
        locale: Locale;
        disabledAt: string | null;
        createdAt: string;
        modules: string[];
    };
    modules: string[];
    members: { id: number; name: string; email: string; roleName: string }[];
    roles: { id: number; name: string }[];
    invitations: {
        id: number;
        email: string;
        roleName: string;
        expiresAt: string;
        pending: boolean;
        url: string;
    }[];
}

export default function Company({ company, modules, members, invitations, roles }: Props) {
    const { locale, t, tRole } = useLocale();
    const { flash } = usePage();
    const date = (value: string) => new Date(value).toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB');

    return (
        <AppLayout
            title={company.name}
            subtitle={`${company.slug} · ${t('companies.created_at')}: ${date(company.createdAt)}`}
            parent={{ label: t('companies.title'), href: '/admin/companies' }}
        >
            {typeof flash.invitation_url === 'string' && <InvitationLink url={flash.invitation_url} />}
            {typeof flash.generated_password === 'string' && (
                <GeneratedPassword username={flash.account_username} password={flash.generated_password} />
            )}

            <Card title={t('companies.details')}>
                <Form
                    action={`/admin/companies/${company.id}`}
                    method="put"
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-2"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('company.name')} error={errors.name}>
                                <NameInput name="name" defaultValue={company.name} required />
                            </Field>
                            <Field label={t('company.locale')} error={errors.locale}>
                                <Select name="locale" defaultValue={company.locale}>
                                    <option value="ar">العربية</option>
                                    <option value="en">English</option>
                                </Select>
                            </Field>
                            <fieldset className="sm:col-span-2">
                                <legend className="text-sm font-semibold text-muted">Modules</legend>
                                <p className="text-sm text-muted">
                                    The modules this company may turn on. Its owner decides which to use.
                                </p>
                                {modules.map((module) => (
                                    <Toggle
                                        key={module}
                                        name="modules[]"
                                        value={module}
                                        label={translate('en', `module.${module}`)}
                                        defaultChecked={company.modules.includes(module)}
                                    />
                                ))}
                            </fieldset>
                            <div className="flex items-center gap-3 sm:col-span-2">
                                <Button disabled={processing}>{t('account.save')}</Button>
                                <Badge tone={company.disabledAt ? 'danger' : 'success'}>
                                    {company.disabledAt ? t('companies.status_disabled') : t('companies.status_active')}
                                </Badge>
                            </div>
                        </>
                    )}
                </Form>
            </Card>

            <Card title={t('companies.members')} icon={Users}>
                <ul className="divide-y divide-line">
                    {members.map((member) => (
                        <li
                            key={member.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                        >
                            <div className="min-w-0">
                                <p className="truncate font-medium">{member.name}</p>
                                <p className="text-sm text-muted">
                                    <Ltr>{member.email}</Ltr>
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Badge>{tRole(member.roleName)}</Badge>
                                {!company.disabledAt && (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        icon={LogIn}
                                        onClick={() =>
                                            router.post(
                                                `/admin/companies/${company.id}/members/${member.id}/impersonation`,
                                            )
                                        }
                                    >
                                        {t('companies.impersonate')}
                                    </Button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </Card>

            <Card title={t('companies.add_member')} icon={UserPlus}>
                <Form
                    action={`/admin/companies/${company.id}/members`}
                    method="post"
                    resetOnSuccess
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-2"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('auth.name')} error={errors.name}>
                                <NameInput name="name" autoComplete="off" required />
                            </Field>
                            <Field label={t('auth.username')} error={errors.username}>
                                <Input name="username" dir="ltr" autoComplete="off" autoCapitalize="none" required />
                            </Field>
                            <Field label={t('auth.email')} error={errors.email}>
                                <Input type="email" name="email" dir="ltr" autoComplete="off" required />
                            </Field>
                            <Field label={t('members.role')} error={errors.role_id}>
                                <Select name="role_id" defaultValue={roles.at(-1)?.id}>
                                    {roles.map((role) => (
                                        <option key={role.id} value={role.id}>
                                            {tRole(role.name)}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label={t('companies.password_optional')} error={errors.password}>
                                <Input type="password" name="password" dir="ltr" autoComplete="new-password" />
                            </Field>
                            <p className="text-sm text-muted sm:col-span-2">{t('companies.add_member_hint')}</p>
                            <div className="sm:col-span-2">
                                <Button icon={UserPlus} disabled={processing}>
                                    {t('companies.add_member')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Card>

            <Card title={t('companies.invite_owner')} icon={MailPlus}>
                <Form
                    action={`/admin/companies/${company.id}/invitations`}
                    method="post"
                    resetOnSuccess
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('companies.owner_email')} error={errors.email}>
                                <Input type="email" name="email" dir="ltr" required />
                            </Field>
                            <Button icon={MailPlus} disabled={processing}>
                                {t('companies.invite_owner')}
                            </Button>
                        </>
                    )}
                </Form>

                {invitations.length > 0 && (
                    <ul className="mt-4 divide-y divide-line border-t border-line">
                        {invitations.map((invitation) => (
                            <InvitationRow key={invitation.id} invitation={invitation} />
                        ))}
                    </ul>
                )}
            </Card>
        </AppLayout>
    );
}

function InvitationRow({ invitation }: { invitation: Props['invitations'][number] }) {
    const { locale, t, tRole } = useLocale();
    const [copied, setCopied] = useState(false);
    const expires = new Date(invitation.expiresAt).toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB');

    return (
        <li className="grid gap-3 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0">
                <p className="truncate font-medium">
                    <Ltr>{invitation.email}</Ltr>
                </p>
                <p className="text-sm text-muted">
                    {tRole(invitation.roleName)} ·{' '}
                    {invitation.pending ? t('members.expires', { date: expires }) : t('members.expired')}
                </p>
            </div>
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
        </li>
    );
}
