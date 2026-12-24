import { router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Landmark } from 'lucide-react';

import { Pagination } from '@/components/Pagination';
import { StepLink } from '@/components/PeriodPicker';
import { Difference } from '@/components/RegisterFigures';
import { Row, td, th } from '@/components/ListView';
import { Badge, Card, EmptyState, Ltr, Money, Select } from '@/components/ui';
import { PosTabs } from '@/components/PosTabs';
import AppLayout from '@/layouts/AppLayout';
import { formatDateTime, formatMonth, shiftMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import type { Paginator, RegisterRow } from '@/types';

interface Props {
    registers: Paginator<RegisterRow>;
    filters: { month: string; cashier: number };
    /** Managers only; empty for a cashier, who sees just their own registers. */
    cashiers: { id: number; name: string }[];
}

export default function RegistersIndex({ registers, filters, cashiers }: Props) {
    const { t, locale } = useLocale();
    const href = (changes: Partial<{ month: string; cashier: number }>) => {
        const query = { ...filters, ...changes };

        return `/registers?${new URLSearchParams({ month: query.month, ...(query.cashier ? { cashier: String(query.cashier) } : {}) })}`;
    };

    return (
        <AppLayout title={t('registers.title')} subtitle={t('registers.subtitle')}>
            <PosTabs />
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-1 items-center gap-1 sm:flex-none">
                        <StepLink
                            href={href({ month: shiftMonth(filters.month, -1) })}
                            label={t('period.previous_month')}
                            icon={ChevronRight}
                        />
                        <p className="min-w-0 flex-1 text-center text-lg font-semibold sm:w-48 sm:flex-none">
                            {formatMonth(filters.month, locale, 'with-year')}
                        </p>
                        <StepLink
                            href={href({ month: shiftMonth(filters.month, 1) })}
                            label={t('period.next_month')}
                            icon={ChevronLeft}
                        />
                    </div>
                    {cashiers.length > 0 && (
                        <div className="min-w-0 basis-48">
                            <Select
                                aria-label={t('registers.cashier')}
                                value={String(filters.cashier)}
                                onChange={(event) => router.get(href({ cashier: Number(event.target.value) }))}
                            >
                                <option value="0">{t('registers.all_cashiers')}</option>
                                {cashiers.map((cashier) => (
                                    <option key={cashier.id} value={cashier.id}>
                                        {cashier.name}
                                    </option>
                                ))}
                            </Select>
                        </div>
                    )}
                </div>
            </Card>

            <Card flush tour="register.history">
                {registers.data.length === 0 ? (
                    <EmptyState icon={Landmark}>{t('registers.empty')}</EmptyState>
                ) : (
                    <div className="overflow-x-clip">
                        <table className="w-full text-sm">
                            <thead>
                                <tr>
                                    <th className={th}>{t('registers.opened')}</th>
                                    <th className={th}>{t('registers.cashier')}</th>
                                    <th className={`${th} text-end`}>{t('registers.expected')}</th>
                                    <th className={`${th} text-end`}>{t('registers.counted')}</th>
                                    <th className={th}>{t('registers.difference')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {registers.data.map((register) => (
                                    <Row key={register.id} href={`/registers/${register.id}`}>
                                        <td className={`${td} whitespace-nowrap`}>
                                            <Ltr>{formatDateTime(register.opened_at, locale)}</Ltr>
                                        </td>
                                        <td className={td}>{register.cashier ?? '—'}</td>
                                        <td className={`${td} text-end whitespace-nowrap`}>
                                            {register.expected_cash === null ? (
                                                '—'
                                            ) : (
                                                <Money value={register.expected_cash} compact />
                                            )}
                                        </td>
                                        <td className={`${td} text-end whitespace-nowrap`}>
                                            {register.counted_cash === null ? (
                                                '—'
                                            ) : (
                                                <Money value={register.counted_cash} compact />
                                            )}
                                        </td>
                                        <td className={td}>
                                            {register.difference === null ? (
                                                <Badge tone="info">{t('registers.status_open')}</Badge>
                                            ) : (
                                                <Difference value={register.difference} />
                                            )}
                                        </td>
                                    </Row>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <Pagination page={registers} />
            </Card>
        </AppLayout>
    );
}
