import { router } from '@inertiajs/react';

import ActivityList, { type ActivityRow } from '@/components/ActivityList';
import { Select } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

interface Props {
    rows: ActivityRow[];
    nextBefore: number | null;
    companies: { id: number; name: string }[];
    company: number;
}

export default function Activity({ rows, nextBefore, companies, company }: Props) {
    const { t } = useLocale();

    return (
        <AppLayout title={t('app.activity')} subtitle={t('activity.platform_subtitle')}>
            <div data-tour="platform.activity" className="max-w-xs">
                <Select
                    aria-label={t('companies.title')}
                    value={company}
                    onChange={(event) =>
                        router.get('/admin/activity', event.target.value === '0' ? {} : { company: event.target.value })
                    }
                >
                    <option value={0}>{t('activity.all_companies')}</option>
                    {companies.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.name}
                        </option>
                    ))}
                </Select>
            </div>
            <ActivityList rows={rows} nextBefore={nextBefore} showCompany query={company ? { company } : {}} />
        </AppLayout>
    );
}
