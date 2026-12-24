import { Form } from '@inertiajs/react';

import { Button, Card, Field, Input } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Password() {
    const { t } = useLocale();

    return (
        <AppLayout
            title={t('account.password')}
            subtitle={t('account.password_subtitle')}
            parent={{ label: t('account.profile'), href: '/account/profile' }}
        >
            <div className="max-w-lg">
                <Card tour="account.password">
                    <Form
                        action="/account/password"
                        method="put"
                        resetOnSuccess
                        resetOnError={['current_password', 'password', 'password_confirmation']}
                        className="grid gap-4"
                    >
                        {({ errors, processing }) => (
                            <>
                                <Field label={t('account.current_password')} error={errors.current_password}>
                                    <Input
                                        type="password"
                                        name="current_password"
                                        dir="ltr"
                                        autoComplete="current-password"
                                        required
                                        autoFocus
                                    />
                                </Field>
                                <Field label={t('account.new_password')} error={errors.password}>
                                    <Input
                                        type="password"
                                        name="password"
                                        dir="ltr"
                                        autoComplete="new-password"
                                        required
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
                                <div>
                                    <Button disabled={processing}>{t('account.password')}</Button>
                                </div>
                            </>
                        )}
                    </Form>
                </Card>
            </div>
        </AppLayout>
    );
}
