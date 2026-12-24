import ActivityList, { type ActivityRow } from '@/components/ActivityList';
import SettingsLayout from '@/layouts/SettingsLayout';
import { useLocale } from '@/lib/i18n';

export default function Activity({ rows, nextBefore }: { rows: ActivityRow[]; nextBefore: number | null }) {
    const { t } = useLocale();

    return (
        <SettingsLayout title={t('app.activity')} subtitle={t('activity.subtitle')}>
            <div data-tour="activity.list">
                <ActivityList rows={rows} nextBefore={nextBefore} />
            </div>
        </SettingsLayout>
    );
}
