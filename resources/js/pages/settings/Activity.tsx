import ActivityList, { type ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Activity({ rows, nextBefore }: { rows: ActivityRow[]; nextBefore: number | null }) {
    const { t } = useLocale();

    return (
        <AppLayout title={t('app.activity')} subtitle={t('activity.subtitle')}>
            <ActivityList rows={rows} nextBefore={nextBefore} />
        </AppLayout>
    );
}
