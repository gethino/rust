import { useForm } from '@inertiajs/react';
import { Banknote, Check } from 'lucide-react';

import { Difference } from '@/components/RegisterFigures';
import { Button, Card, Field, Ltr, Money, MoneyInput, Textarea } from '@/components/ui';
import { Denomination } from '@/components/Denomination';
import { PosTabs } from '@/components/PosTabs';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { formatMoney, parseMilli } from '@/lib/money';
import type { RegisterRow, RegisterTotals } from '@/types';

interface Props {
    register: RegisterRow;
    totals: RegisterTotals;
    expected_cash: number;
    count_mode: 'total' | 'denominations';
    denominations: number[];
}

export default function CloseRegister({ register, totals, expected_cash, count_mode, denominations }: Props) {
    const { t } = useLocale();
    const form = useForm({
        counted_cash: '',
        counts: Object.fromEntries(denominations.map((denomination) => [denomination, ''])) as Record<number, string>,
        note: '',
    });
    const { data } = form;

    const countOf = (denomination: number) => Number.parseInt(data.counts[denomination] ?? '', 10) || 0;
    const counted =
        count_mode === 'total'
            ? parseMilli(data.counted_cash)
            : denominations.reduce((sum, denomination) => sum + denomination * countOf(denomination), 0);

    const submit = () => {
        form.transform((current) => ({
            note: current.note,
            ...(count_mode === 'total'
                ? { counted_cash: current.counted_cash }
                : {
                      counts: denominations.map((denomination) => ({
                          denomination,
                          count: countOf(denomination),
                      })),
                  }),
        }));
        form.post(`/registers/${register.id}/closure`);
    };

    return (
        <AppLayout title={t('registers.close_title')} subtitle={t('registers.close_subtitle')}>
            <PosTabs />
            <div className="grid items-start gap-4 lg:grid-cols-2">
                <Card title={t('registers.expected')} icon={Banknote} tour="register.expected">
                    <dl className="grid gap-2 text-sm">
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">{t('registers.float')}</dt>
                            <dd className="font-semibold">
                                <Money value={register.opening_float} compact />
                            </dd>
                        </div>
                        {totals.methods.map((total) => (
                            <div key={total.method} className="flex justify-between gap-3">
                                <dt className="text-muted">
                                    {t(`payments.method.${total.method}`)} ·{' '}
                                    {t('registers.sales_count', { count: total.count })}
                                </dt>
                                <dd className="font-semibold">
                                    <Money value={total.amount} compact />
                                </dd>
                            </div>
                        ))}
                        {totals.reversed_count > 0 && (
                            <div className="flex justify-between gap-3">
                                <dt className="text-muted">
                                    {t('registers.reversed')} · {totals.reversed_count}
                                </dt>
                                <dd className="text-muted">
                                    <Money value={totals.reversed_cash} compact />
                                </dd>
                            </div>
                        )}
                    </dl>
                    <p className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-4">
                        <span className="font-semibold">{t('registers.expected')}</span>
                        <span className="text-2xl font-bold">
                            <Money value={expected_cash} compact currencyClassName="text-base font-semibold" />
                        </span>
                    </p>
                </Card>

                <Card title={t('registers.count_label')} icon={Check} tour="register.count">
                    <form
                        className="grid gap-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            submit();
                        }}
                    >
                        {count_mode === 'total' ? (
                            <Field label={t('registers.counted')} error={form.errors.counted_cash}>
                                <MoneyInput
                                    autoFocus
                                    value={data.counted_cash}
                                    onChange={(event) => form.setData('counted_cash', event.target.value)}
                                />
                            </Field>
                        ) : (
                            <Field label={t('registers.count_each')} error={form.errors.counts}>
                                <ul className="grid gap-2">
                                    {denominations.map((denomination, index) => (
                                        <li key={denomination} className="flex items-center justify-between gap-3">
                                            <span className="flex items-center gap-3 font-medium">
                                                <Denomination value={denomination} />
                                                <Ltr>{formatMoney(denomination, true)}</Ltr>
                                            </span>
                                            <input
                                                dir="ltr"
                                                inputMode="numeric"
                                                autoComplete="off"
                                                autoFocus={index === 0}
                                                aria-label={`${formatMoney(denomination, true)} · ${t('registers.count_of')}`}
                                                className="min-h-11 w-28 rounded-[10px] border border-line bg-surface px-3 text-end"
                                                value={data.counts[denomination]}
                                                onChange={(event) =>
                                                    form.setData('counts', {
                                                        ...data.counts,
                                                        [denomination]: event.target.value.replace(/\D/g, ''),
                                                    })
                                                }
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </Field>
                        )}

                        <p className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
                            <span className="text-sm text-muted">
                                {t('registers.counted')}:{' '}
                                <span className="font-semibold text-ink">
                                    <Money value={counted ?? 0} compact />
                                </span>
                            </span>
                            {counted !== null && (count_mode === 'denominations' || data.counted_cash !== '') && (
                                <Difference value={counted - expected_cash} />
                            )}
                        </p>

                        <Field label={t('registers.note')} error={form.errors.note}>
                            <Textarea
                                rows={2}
                                value={data.note}
                                onChange={(event) => form.setData('note', event.target.value)}
                            />
                        </Field>

                        <div>
                            <Button
                                icon={Check}
                                disabled={form.processing || counted === null}
                                data-tour="register.submit"
                            >
                                {t('registers.close_submit')}
                            </Button>
                        </div>
                    </form>
                </Card>
            </div>
        </AppLayout>
    );
}
