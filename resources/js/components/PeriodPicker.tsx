import { Form, Link } from '@inertiajs/react';
import { Check, ChevronLeft, ChevronRight, FileDown, type LucideIcon } from 'lucide-react';

import { Tabs } from '@/components/ListToolbar';
import { AnchorButton, Button, Field, Input } from '@/components/ui';
import { shiftMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import type { Period, PeriodKind, ReportKind } from '@/types';

/** The query string that asks the server for this period again. */
export function periodQuery(p: Period): string {
    const params: Record<string, string> =
        p.period === 'year'
            ? { period: 'year', year: String(p.year) }
            : p.period === 'custom'
              ? { period: 'custom', from: p.from, to: p.to }
              : { period: 'month', month: p.month };

    return new URLSearchParams(params).toString();
}

const kinds: PeriodKind[] = ['month', 'year', 'custom'];

/** Month, year or custom range for a report page; every choice is a GET visit to `path`. */
export function PeriodPicker({ path, period }: { path: string; period: Period }) {
    const { t } = useLocale();
    const href = (changes: Partial<Period>) => `${path}?${periodQuery({ ...period, ...changes })}`;
    const step =
        period.period === 'year'
            ? {
                  previous: href({ year: period.year - 1 }),
                  next: href({ year: period.year + 1 }),
                  previousLabel: t('period.previous_year'),
                  nextLabel: t('period.next_year'),
              }
            : {
                  previous: href({ month: shiftMonth(period.month, -1) }),
                  next: href({ month: shiftMonth(period.month, 1) }),
                  previousLabel: t('period.previous_month'),
                  nextLabel: t('period.next_month'),
              };

    return (
        <section data-tour="report.period" className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
                <Tabs
                    preserveScroll
                    tabs={kinds.map((kind) => ({
                        label: t(`period.${kind}`),
                        href: href({ period: kind }),
                        active: period.period === kind,
                    }))}
                />
                {period.period === 'custom' ? (
                    <p className="min-w-0 flex-1 basis-52 font-semibold sm:text-end">
                        <bdi>{period.label}</bdi>
                    </p>
                ) : (
                    <div className="flex min-w-0 flex-1 basis-60 items-center gap-1 sm:justify-end">
                        <StepLink href={step.previous} label={step.previousLabel} icon={ChevronRight} />
                        <p className="min-w-0 flex-1 text-center font-semibold sm:w-44 sm:flex-none">
                            <bdi>{period.label}</bdi>
                        </p>
                        <StepLink href={step.next} label={step.nextLabel} icon={ChevronLeft} />
                    </div>
                )}
            </div>
            {period.period === 'custom' && (
                <Form
                    key={`${period.from}_${period.to}`}
                    action={path}
                    method="get"
                    options={{ preserveScroll: true }}
                    className="flex flex-wrap items-end gap-3"
                >
                    <input type="hidden" name="period" value="custom" />
                    <div className="min-w-0 flex-1 basis-40">
                        <Field label={t('period.from')}>
                            <Input name="from" type="date" dir="ltr" defaultValue={period.from} required />
                        </Field>
                    </div>
                    <div className="min-w-0 flex-1 basis-40">
                        <Field label={t('period.to')}>
                            <Input name="to" type="date" dir="ltr" defaultValue={period.to} required />
                        </Field>
                    </div>
                    <Button icon={Check} variant="secondary">
                        {t('period.apply')}
                    </Button>
                    <p className="w-full text-xs text-muted">{t('period.custom_hint')}</p>
                </Form>
            )}
        </section>
    );
}

/** A 44px previous/next arrow link; pass the RTL-facing chevron (ChevronRight for previous). */
export function StepLink({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
    return (
        <Link
            href={href}
            preserveScroll
            aria-label={label}
            title={label}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-line text-muted hover:border-brand hover:text-brand-text"
        >
            <Icon aria-hidden className="size-5 ltr:rotate-180" />
        </Link>
    );
}

/** Opens the report's printable PDF for the same period in a new tab. */
export function ReportPdfButton({ kind, period }: { kind: ReportKind; period: Period }) {
    const { t } = useLocale();

    return (
        <AnchorButton
            href={`/reports/${kind}/pdf?${periodQuery(period)}`}
            target="_blank"
            rel="noopener"
            variant="secondary"
            icon={FileDown}
            data-tour="report.pdf"
        >
            {t('pdf.open')}
        </AnchorButton>
    );
}
