import { Form, Link } from '@inertiajs/react';
import { LogIn } from 'lucide-react';

import { Button, Field, Input } from '@/components/ui';
import GuestLayout from '@/layouts/GuestLayout';
import { useLocale } from '@/lib/i18n';

export default function Login() {
    const { t } = useLocale();

    return (
        <GuestLayout title={t('auth.login')} subtitle={t('auth.login_subtitle')}>
            <Form action="/login" method="post" resetOnError={['password']} className="grid gap-4">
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
                        <Field label={t('auth.password')} error={errors.password}>
                            <Input type="password" name="password" dir="ltr" autoComplete="current-password" required />
                        </Field>
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                            <input type="checkbox" name="remember" value="1" className="size-5 accent-brand" />
                            {t('auth.remember')}
                        </label>
                        <Button icon={LogIn} disabled={processing}>
                            {t('auth.login')}
                        </Button>
                        <Link href="/forgot-password" className="text-center text-sm text-brand-text hover:underline">
                            {t('auth.forgot')}
                        </Link>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
