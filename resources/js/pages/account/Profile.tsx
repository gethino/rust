import { Form, Link } from '@inertiajs/react';
import { KeyRound } from 'lucide-react';

import { Button, Card, Field, Input, NameInput } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Profile({ profile }: { profile: { name: string; username: string; email: string } }) {
    const { t } = useLocale();

    return (
        <AppLayout
            title={t('account.profile')}
            subtitle={t('account.profile_subtitle')}
            actions={
                <Link
                    href="/account/password"
                    className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line px-4 text-sm font-medium hover:bg-canvas"
                >
                    <KeyRound aria-hidden className="size-4" />
                    {t('account.password')}
                </Link>
            }
        >
            <div className="max-w-lg">
                <Card tour="account.profile">
                    <Form
                        action="/account/profile"
                        method="put"
                        resetOnError={['current_password']}
                        resetOnSuccess={['current_password']}
                        className="grid gap-4"
                    >
                        {({ errors, processing }) => (
                            <>
                                <Field label={t('auth.name')} error={errors.name}>
                                    <NameInput name="name" defaultValue={profile.name} autoComplete="name" required />
                                </Field>
                                <Field label={t('auth.username')} error={errors.username}>
                                    <Input
                                        name="username"
                                        dir="ltr"
                                        defaultValue={profile.username}
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        required
                                    />
                                </Field>
                                <Field label={t('auth.email')} error={errors.email}>
                                    <Input
                                        type="email"
                                        name="email"
                                        dir="ltr"
                                        defaultValue={profile.email}
                                        autoComplete="email"
                                        required
                                    />
                                </Field>
                                <Field label={t('account.confirm_with_password')} error={errors.current_password}>
                                    <Input
                                        type="password"
                                        name="current_password"
                                        dir="ltr"
                                        autoComplete="current-password"
                                        required
                                    />
                                </Field>
                                <div>
                                    <Button disabled={processing}>{t('account.save')}</Button>
                                </div>
                            </>
                        )}
                    </Form>
                </Card>
            </div>
        </AppLayout>
    );
}
