import { Form } from '@inertiajs/react';

import { Button, Field, Input, Ltr } from '@/components/ui';
import GuestLayout from '@/layouts/GuestLayout';
import { useLocale } from '@/lib/i18n';

interface Props {
    invitation: { email: string; tenant: string; role: string; pending: boolean };
    hasAccount: boolean;
    acceptUrl: string;
}

export default function AcceptInvitation({ invitation, hasAccount, acceptUrl }: Props) {
    const { t, tRole } = useLocale();

    return (
        <GuestLayout
            title={t('auth.invited_title', { company: invitation.tenant })}
            subtitle={invitation.pending ? t('auth.invited_body', { role: tRole(invitation.role) }) : undefined}
        >
            {!invitation.pending ? (
                <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-text">
                    {t('auth.invitation_invalid')}
                </p>
            ) : (
                <Form action={acceptUrl} method="post" resetOnError className="grid gap-4">
                    {({ errors, processing }) => (
                        <>
                            {hasAccount ? (
                                <>
                                    <p className="text-sm">{t('auth.existing_account')}</p>
                                    <p className="text-sm font-medium">
                                        <Ltr>{invitation.email}</Ltr>
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm">{t('auth.new_account')}</p>
                                    <Field label={t('auth.email')}>
                                        <Input value={invitation.email} dir="ltr" disabled />
                                    </Field>
                                    <Field label={t('auth.name')} error={errors.name}>
                                        <Input name="name" autoComplete="name" required autoFocus />
                                    </Field>
                                    <Field label={t('auth.username')} error={errors.username}>
                                        <Input
                                            name="username"
                                            dir="ltr"
                                            autoComplete="username"
                                            autoCapitalize="none"
                                            required
                                        />
                                    </Field>
                                </>
                            )}

                            <Field label={t('auth.password')} error={errors.password}>
                                <Input
                                    type="password"
                                    name="password"
                                    dir="ltr"
                                    autoComplete={hasAccount ? 'current-password' : 'new-password'}
                                    required
                                />
                            </Field>

                            {!hasAccount && (
                                <Field label={t('auth.password_confirmation')} error={errors.password_confirmation}>
                                    <Input
                                        type="password"
                                        name="password_confirmation"
                                        dir="ltr"
                                        autoComplete="new-password"
                                        required
                                    />
                                </Field>
                            )}

                            <Button disabled={processing}>{t('auth.accept')}</Button>
                        </>
                    )}
                </Form>
            )}
        </GuestLayout>
    );
}
