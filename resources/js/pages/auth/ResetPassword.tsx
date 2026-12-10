import { Form, Link } from '@inertiajs/react';

import { Button, Field, Input } from '@/components/ui';
import GuestLayout from '@/layouts/GuestLayout';
import { useLocale } from '@/lib/i18n';

interface Props {
    token: string;
    username: string;
    valid: boolean;
}

export default function ResetPassword({ token, username, valid }: Props) {
    const { t } = useLocale();

    return (
        <GuestLayout title={t('auth.reset_title')} subtitle={valid ? t('auth.reset_subtitle') : undefined}>
            {!valid ? (
                <>
                    <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-text">
                        {t('auth.reset_invalid')}
                    </p>
                    <Link href="/forgot-password" className="text-center text-sm text-brand-text hover:underline">
                        {t('auth.send_reset_link')}
                    </Link>
                </>
            ) : (
                <Form
                    action="/reset-password"
                    method="post"
                    transform={(data) => ({ ...data, token, username })}
                    resetOnError={['password', 'password_confirmation']}
                    className="grid gap-4"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('auth.username')} error={errors.username ?? errors.email}>
                                <Input value={username} dir="ltr" autoComplete="username" readOnly />
                            </Field>
                            <Field label={t('account.new_password')} error={errors.password}>
                                <Input
                                    type="password"
                                    name="password"
                                    dir="ltr"
                                    autoComplete="new-password"
                                    required
                                    autoFocus
                                />
                            </Field>
                            <Field label={t('auth.password_confirmation')} error={errors.password_confirmation}>
                                <Input
                                    type="password"
                                    name="password_confirmation"
                                    dir="ltr"
                                    autoComplete="new-password"
                                    required
                                />
                            </Field>
                            <Button disabled={processing}>{t('auth.reset_submit')}</Button>
                        </>
                    )}
                </Form>
            )}
        </GuestLayout>
    );
}
