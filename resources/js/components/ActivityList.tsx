import { Link } from '@inertiajs/react';
import { History } from 'lucide-react';

import { Card, EmptyState, Ltr, Money } from '@/components/ui';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import { formatQuantity } from '@/lib/money';

export interface ActivityRow {
    id: number;
    action: string;
    userName: string | null;
    impersonatorName: string | null;
    company: string | null;
    subjectLabel: string | null;
    detail: string | null;
    changes: Change[] | null;
    createdAt: string;
}

/** One thing an edit changed. Amounts are dirhams, quantities thousandths. */
export interface Change {
    field: string;
    item?: string;
    from?: string | number | null;
    to?: string | number | null;
    quantity?: number;
    price?: number;
}

const moneyFields = new Set(['discount', 'total', 'item.price']);

function ChangeLine({ change }: { change: Change }) {
    const { t } = useLocale();
    const label = t(`change.${change.field}` as TranslationKey);

    if (change.field === 'item.added' || change.field === 'item.removed') {
        return (
            <>
                {label}: <span className="font-medium text-ink">{change.item}</span>{' '}
                <Ltr>{formatQuantity(change.quantity ?? 0)}</Ltr> × <Money value={change.price ?? 0} compact />
            </>
        );
    }

    const show = (value: Change['from']) => {
        if (value === null || value === undefined || value === '') {
            return t('change.none');
        }
        if (moneyFields.has(change.field)) {
            return <Money value={Number(value)} compact />;
        }
        if (change.field === 'item.quantity') {
            return <Ltr>{formatQuantity(Number(value))}</Ltr>;
        }

        return change.field.endsWith('date') ? <Ltr>{value}</Ltr> : value;
    };

    return (
        <>
            {label}
            {change.item && <> ({change.item})</>}: {show(change.from)}{' '}
            <span aria-hidden className="rtl:inline-block rtl:-scale-x-100">
                →
            </span>{' '}
            <span className="font-medium text-ink">{show(change.to)}</span>
        </>
    );
}

/** A timeline, newest first: who did what, then when. A record's own history leaves out the record's label. */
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
        <ul>
            {rows.map((row, index) => (
                <li
                    key={row.id}
                    className="relative grid gap-0.5 pb-4 ps-6 before:absolute before:start-[5px] before:top-4 before:-bottom-1 before:w-px before:bg-line last:pb-0 last:before:hidden"
                >
                    <span
                        aria-hidden
                        className={`absolute start-0 top-1 size-[11px] rounded-full border-2 border-brand ${index === 0 ? 'bg-brand' : 'bg-surface'}`}
                    />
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
                    {row.changes && (
                        <ul className="grid gap-0.5 text-xs text-muted">
                            {row.changes.map((change, index) => (
                                <li key={index} className="[overflow-wrap:anywhere]">
                                    <ChangeLine change={change} />
                                </li>
                            ))}
                        </ul>
                    )}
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
