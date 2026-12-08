import { Link } from '@inertiajs/react';
import { History } from 'lucide-react';

import { Card, EmptyState, Ltr } from '@/components/ui';
import { type TranslationKey, useLocale } from '@/lib/i18n';

export interface ActivityRow {
    id: number;
    action: string;
    userName: string | null;
    impersonatorName: string | null;
    company: string | null;
    subjectLabel: string | null;
    detail: string | null;
    createdAt: string;
}

/** Compact rows: who did what, then when. A record's own history leaves out the record's label. */
export function ActivityRows({
    rows,
    showSubject = true,
    showCompany = false,
}: {
    rows: ActivityRow[];
    showSubject?: boolean;
    showCompany?: boolean;
}) {
    const { locale, t } = useLocale();
    const time = (value: string) =>
        new Date(value).toLocaleString(locale === 'ar' ? 'ar-LY' : 'en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });

    return (
        <ul className="divide-y divide-line">
            {rows.map((row) => (
                <li key={row.id} className="grid gap-0.5 py-2 first:pt-0 last:pb-0">
                    <p className="text-sm">
                        <span className="font-semibold">{row.userName ?? t('activity.someone')}</span>{' '}
                        {t(`activity.${row.action}` as TranslationKey)}
                        {showSubject && row.subjectLabel && (
                            <>
                                {' '}
                                <span className="font-medium">
                                    <Ltr>{row.subjectLabel}</Ltr>
                                </span>
                            </>
                        )}
                        {row.detail && (
                            <>
                                {' · '}
                                <Ltr>{row.detail}</Ltr>
                            </>
                        )}
                    </p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                        <span>{time(row.createdAt)}</span>
                        {row.impersonatorName && <span>{t('activity.via', { name: row.impersonatorName })}</span>}
                        {showCompany && row.company && <span>{row.company}</span>}
                    </p>
                </li>
            ))}
        </ul>
    );
}

/** A full, paged activity page. */
export default function ActivityList({
    rows,
    nextBefore,
    showCompany = false,
    query = {},
}: {
    rows: ActivityRow[];
    nextBefore: number | null;
    showCompany?: boolean;
    query?: Record<string, string | number>;
}) {
    const { t } = useLocale();

    if (rows.length === 0) {
        return (
            <Card>
                <EmptyState icon={History}>{t('activity.empty')}</EmptyState>
            </Card>
        );
    }

    return (
        <Card>
            <ActivityRows rows={rows} showCompany={showCompany} />
            {nextBefore && (
                <div className="mt-4 border-t border-line pt-4 text-center">
                    <Link
                        href="?"
                        data={{ ...query, before: nextBefore }}
                        preserveScroll
                        className="text-sm font-medium text-brand-text hover:underline"
                    >
                        {t('activity.older')}
                    </Link>
                </div>
            )}
        </Card>
    );
}
