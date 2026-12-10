import { Form, Link } from '@inertiajs/react';

import { Button, Field, Input } from '@/components/ui';
import GuestLayout from '@/layouts/GuestLayout';
import { useLocale } from '@/lib/i18n';

export default function ForgotPassword() {
    const { t } = useLocale();

    return (
        <GuestLayout title={t('auth.forgot_title')} subtitle={t('auth.forgot_subtitle')}>
            <Form action="/forgot-password" method="post" className="grid gap-4">
                {({ errors, processing }) => (
                    <>
                        <Field label={t('auth.username')} error={errors.username}>
                            <Input
                                name="username"
                                dir="ltr"
                                autoComplete="username"
                                autoCapitalize="none"
                                required
                                autoFocus
                            />
                        </Field>
                        <Button disabled={processing}>{t('auth.send_reset_link')}</Button>
                        <Link href="/login" className="text-center text-sm text-brand-text hover:underline">
                            {t('auth.back_to_login')}
                        </Link>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
