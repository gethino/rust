import { usePage } from '@inertiajs/react';

import { Card } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Dashboard() {
    const { auth, tenant } = usePage().props;
    const { t } = useLocale();

    return (
        <AppLayout title={t('app.dashboard')}>
            <Card>
                <p className="font-medium">{t('app.welcome', { name: auth?.name ?? '' })}</p>
                <p className="mt-1 text-sm text-muted">{t('app.welcome_body', { company: tenant?.name ?? '' })}</p>
            </Card>
        </AppLayout>
    );
}
